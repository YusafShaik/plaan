package com.mandren;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import com.mandren.dto.request.SaveOrgRoleRequest;
import com.mandren.dto.response.AuditEventResponse;
import com.mandren.dto.response.OrgRoleResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.*;
import com.mandren.repository.*;
import com.mandren.security.CustomUserDetails;
import com.mandren.security.RbacPermissions;
import com.mandren.service.AuditLogService;
import com.mandren.service.OrgTeamService;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
class RbacAndAuditLogTests {

    @Autowired private WebApplicationContext wac;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private OrgRoleRepository orgRoleRepository;
    @Autowired private ItemTypeRepository itemTypeRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private OrgTeamService orgTeamService;
    @Autowired private AuditLogService auditLogService;

    private MockMvc mockMvc;

    @BeforeEach
    void setupMockMvc() {
        mockMvc = MockMvcBuilders.webAppContextSetup(wac)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    @Test
    void operatorWithoutClosePostOrDeleteAuthoritiesReceivesForbidden() throws Exception {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("RBAC Org " + uid).slug("rbac-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        User operator = userRepository.save(User.builder()
                .organization(org)
                .email("op-" + uid + "@mandren.com")
                .passwordHash(passwordEncoder.encode("pass123"))
                .fullName("Floor Operator")
                .role(Role.ROLE_OPERATOR)
                .active(true)
                .build());
        CustomUserDetails opDetails = new CustomUserDetails(operator);

        mockMvc.perform(post("/api/v1/manufacturing/production-orders/99999/close")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/manufacturing/production-orders/99999/cancel")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/manufacturing/production-orders/99999")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/finance/sales-invoices/99999/post")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/finance/sales-invoices/99999")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/inventory/stock-adjustments/99999/post")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/org/audit-logs")
                        .with(SecurityMockMvcRequestPostProcessors.user(opDetails)))
                .andExpect(status().isForbidden());
    }

    @Test
    void customOrgRoleGrantsExactActionPermissionsViaPreAuthorize() throws Exception {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("Custom Role Org " + uid).slug("cr-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        OrgRoleResponse closeOnlyRole = orgTeamService.createRole(org.getId(), new SaveOrgRoleRequest(
                "Closer " + uid,
                "Can view/close MOs",
                "brand",
                List.of("MANUFACTURING", "FINANCE"),
                List.of(RbacPermissions.MO_VIEW, RbacPermissions.MO_CLOSE),
                true
        ));
        assertTrue(closeOnlyRole.permissions().contains(RbacPermissions.MO_CLOSE));

        User supervisor = userRepository.save(User.builder()
                .organization(org)
                .email("sup-" + uid + "@mandren.com")
                .passwordHash(passwordEncoder.encode("pass123"))
                .fullName("Line Supervisor")
                .role(Role.ROLE_OPERATOR)
                .orgRole(orgRoleRepository.findById(closeOnlyRole.id()).orElseThrow())
                .active(true)
                .build());
        CustomUserDetails supDetails = new CustomUserDetails(supervisor);

        // Has MO_CLOSE -> passes @PreAuthorize and hits service (404 for nonexistent ID, NOT 403!)
        mockMvc.perform(post("/api/v1/manufacturing/production-orders/99999/close")
                        .with(SecurityMockMvcRequestPostProcessors.user(supDetails)))
                .andExpect(status().isNotFound());

        // Still lacks INVOICE_POST and RECORD_DELETE -> 403 Forbidden
        mockMvc.perform(post("/api/v1/finance/sales-invoices/99999/post")
                        .with(SecurityMockMvcRequestPostProcessors.user(supDetails)))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/manufacturing/production-orders/99999")
                        .with(SecurityMockMvcRequestPostProcessors.user(supDetails)))
                .andExpect(status().isForbidden());
    }

    @Test
    void jpaAuditingPopulatesActorsAndAuditLogEndpointReturnsEvents() throws Exception {
        String uid = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("Audit Org " + uid).slug("aud-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        User admin = userRepository.save(User.builder()
                .organization(org)
                .email("admin-" + uid + "@mandren.com")
                .passwordHash(passwordEncoder.encode("pass123"))
                .fullName("Org Admin")
                .role(Role.ROLE_ORG_ADMIN)
                .active(true)
                .build());
        CustomUserDetails adminDetails = new CustomUserDetails(admin);

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(adminDetails, null, adminDetails.getAuthorities()));
        try {
            ItemType type = itemTypeRepository.saveAndFlush(ItemType.builder()
                    .organization(org).name("Widgets " + uid).build());
            assertEquals(admin.getId(), type.getCreatedById());
            assertEquals(admin.getId(), type.getUpdatedById());

            auditLogService.record(org.getId(), "FINANCE", "SALES_INVOICE", 101L, "SI-101",
                    "POST", "Posted invoice SI-101", Map.of("status", "DRAFT"), Map.of("status", "POSTED"));
        } finally {
            SecurityContextHolder.clearContext();
        }

        mockMvc.perform(get("/api/v1/org/audit-logs")
                        .param("module", "FINANCE")
                        .contentType(MediaType.APPLICATION_JSON)
                        .with(SecurityMockMvcRequestPostProcessors.user(adminDetails)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.content[0].entityCode").value("SI-101"))
                .andExpect(jsonPath("$.data.content[0].action").value("POST"))
                .andExpect(jsonPath("$.data.content[0].actorUserId").value(admin.getId()));
    }
}
