package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateOrganizationRequest;
import com.mandren.dto.request.UpdateOrganizationStatusRequest;
import com.mandren.dto.response.OrganizationResponse;
import com.mandren.entity.Organization;
import com.mandren.entity.PasswordResetToken;
import com.mandren.entity.Role;
import com.mandren.entity.User;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.PasswordResetTokenRepository;
import com.mandren.repository.UserRepository;
import com.mandren.service.PlatformOrganizationService;
import com.mandren.service.ResendEmailClient;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PlatformOrganizationServiceImpl implements PlatformOrganizationService {

    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final com.mandren.service.OrganizationConfigService organizationConfigService;
    private final ObjectProvider<ResendEmailClient> resendEmailClient;

    @Override
    @Transactional(readOnly = true)
    public List<OrganizationResponse> getAllOrganizations() {
        List<Organization> orgs = organizationRepository
                .findAll(Sort.by(Sort.Direction.DESC, "createdAt", "id"))
                .stream()
                .filter(org -> !"plaan-platform".equals(org.getSlug()))
                .toList();

        if (orgs.isEmpty()) {
            return List.of();
        }

        // Batch query to eliminate N+1 database roundtrips
        List<Long> orgIds = orgs.stream().map(Organization::getId).toList();
        List<User> admins = userRepository.findByOrganizationIdInAndRoleIn(
                orgIds,
                List.of(Role.ROLE_ORG_ADMIN, Role.ROLE_ADMIN)
        );

        Map<Long, User> adminMap = admins.stream()
                .collect(Collectors.toMap(
                        u -> u.getOrganization().getId(),
                        u -> u,
                        (existing, replacement) -> existing
                ));

        return orgs.stream()
                .map(org -> {
                    User admin = adminMap.get(org.getId());
                    return new OrganizationResponse(
                            org.getId(),
                            org.getName(),
                            org.getSlug(),
                            org.getCountry(),
                            org.getBaseCurrency(),
                            org.getTimeZone(),
                            org.isActive(),
                            admin != null ? admin.getFullName() : "Unassigned",
                            admin != null ? admin.getEmail() : "N/A",
                            org.getCreatedAt()
                    );
                })
                .toList();
    }

    @Override
    @Transactional
    public OrganizationResponse createOrganization(CreateOrganizationRequest request) {
        log.info("Creating new customer workspace for: {}", request.organizationName());

        if (userRepository.existsByEmail(request.adminEmail())) {
            throw new IllegalArgumentException("Administrator email is already registered");
        }

        String slug = generateSlug(request.organizationName());

        Organization organization = Organization.builder()
                .name(request.organizationName().trim())
                .slug(slug)
                .country(request.country().trim())
                .baseCurrency(request.baseCurrency().trim())
                .timeZone(request.timeZone().trim())
                .active(true)
                .build();

        Organization savedOrg = organizationRepository.saveAndFlush(organization);

        ResendEmailClient resend = resendEmailClient.getIfAvailable();
        boolean useResend = resend != null && resend.isConfigured();

        // When Resend is configured, issue an unguessable password and email a 24h setup link.
        String initialPassword = useResend ? UUID.randomUUID().toString() + UUID.randomUUID() : "12345678";
        User adminUser = User.builder()
                .organization(savedOrg)
                .email(request.adminEmail().trim().toLowerCase())
                .passwordHash(passwordEncoder.encode(initialPassword))
                .fullName(request.adminFullName().trim())
                .role(Role.ROLE_ORG_ADMIN)
                .active(true)
                .build();

        User savedAdmin = userRepository.save(adminUser);

        organizationConfigService.applyPreset(
                savedOrg.getId(),
                request.flowPreset(),
                Boolean.TRUE.equals(request.allowOrgAdminCustomization())
        );

        if (useResend) {
            String rawToken = UUID.randomUUID().toString();
            passwordResetTokenRepository.save(PasswordResetToken.builder()
                    .user(savedAdmin)
                    .tokenHash(sha256Hex(rawToken))
                    .expiresAt(LocalDateTime.now().plusHours(24))
                    .build());
            resend.sendWorkspaceInvite(savedAdmin.getEmail(), savedAdmin.getFullName(), savedOrg.getName(), rawToken, 24);
        }

        log.info("Created organization {} (slug: {}) with admin {}",
                savedOrg.getName(), savedOrg.getSlug(), savedAdmin.getEmail());

        return new OrganizationResponse(
                savedOrg.getId(),
                savedOrg.getName(),
                savedOrg.getSlug(),
                savedOrg.getCountry(),
                savedOrg.getBaseCurrency(),
                savedOrg.getTimeZone(),
                savedOrg.isActive(),
                adminUser.getFullName(),
                adminUser.getEmail(),
                savedOrg.getCreatedAt()
        );
    }

    @Override
    @Transactional
    public OrganizationResponse updateOrganizationStatus(Long id, UpdateOrganizationStatusRequest request) {
        Organization organization = organizationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + id));

        organization.setActive(request.active());
        Organization updated = organizationRepository.save(organization);
        log.info("Updated organization {} (id: {}) active status to: {}", updated.getName(), id, updated.isActive());

        User admin = userRepository.findFirstByOrganizationIdAndRoleIn(
                updated.getId(),
                List.of(Role.ROLE_ORG_ADMIN, Role.ROLE_ADMIN)
        ).orElse(null);

        return new OrganizationResponse(
                updated.getId(),
                updated.getName(),
                updated.getSlug(),
                updated.getCountry(),
                updated.getBaseCurrency(),
                updated.getTimeZone(),
                updated.isActive(),
                admin != null ? admin.getFullName() : "Unassigned",
                admin != null ? admin.getEmail() : "N/A",
                updated.getCreatedAt()
        );
    }

    private String generateSlug(String name) {
        String base = name.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (base.isBlank()) {
            base = "org";
        }
        String candidate = base;
        int counter = 1;
        while (organizationRepository.existsBySlug(candidate)) {
            candidate = base + "-" + counter;
            counter++;
            if (counter > 100) {
                candidate = base + "-" + UUID.randomUUID().toString().substring(0, 6);
                break;
            }
        }
        return candidate;
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
