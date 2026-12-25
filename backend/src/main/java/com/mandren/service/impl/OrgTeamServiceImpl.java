package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.SaveOrgRoleRequest;
import com.mandren.dto.request.SaveOrgUserRequest;
import com.mandren.dto.response.OrgRoleResponse;
import com.mandren.dto.response.OrgUserResponse;
import com.mandren.entity.OrgRole;
import com.mandren.entity.Organization;
import com.mandren.entity.Role;
import com.mandren.entity.User;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrgRoleRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.UserRepository;
import com.mandren.security.RbacPermissions;
import com.mandren.service.AuditLogService;
import com.mandren.service.OrgTeamService;
import com.mandren.service.SubscriptionService;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class OrgTeamServiceImpl implements OrgTeamService {

    private static final Set<String> VALID_COLORS = Set.of("brand", "emerald", "amber", "sky", "rose");

    private final OrgRoleRepository orgRoleRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService auditLogService;
    private final SubscriptionService subscriptionService;

    @Override
    @Transactional(readOnly = true)
    public List<OrgRoleResponse> getRoles(Long orgId) {
        return orgRoleRepository.findByOrganizationIdOrderByNameAsc(orgId).stream()
                .map(r -> mapRole(r, userRepository.countByOrganizationIdAndOrgRoleId(orgId, r.getId())))
                .toList();
    }

    @Override
    @Transactional
    public OrgRoleResponse createRole(Long orgId, SaveOrgRoleRequest request) {
        String trimmedName = request.name().trim();
        if (orgRoleRepository.existsByOrganizationIdAndNameIgnoreCase(orgId, trimmedName)) {
            throw new IllegalArgumentException("A role named '" + trimmedName + "' already exists in this workspace.");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        OrgRole role = OrgRole.builder()
                .organization(org)
                .name(trimmedName)
                .description(cleanText(request.description()))
                .color(normalizeColor(request.color()))
                .allowedModules(normalizeModules(request.allowedModules()))
                .permissions(RbacPermissions.normalize(request.permissions()))
                .active(request.active() == null || request.active())
                .build();

        OrgRole saved = orgRoleRepository.save(role);
        auditLogService.record(orgId, "ADMIN", "ORG_ROLE", saved.getId(), saved.getName(),
                "CREATE", "Created role " + saved.getName(), null,
                java.util.Map.of("modules", saved.getAllowedModules(), "permissions", saved.getPermissions()));
        return mapRole(saved, 0L);
    }

    @Override
    @Transactional
    public OrgRoleResponse updateRole(Long orgId, Long roleId, SaveOrgRoleRequest request) {
        OrgRole role = orgRoleRepository.findByIdAndOrganizationId(roleId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found with id: " + roleId));

        String trimmedName = request.name().trim();
        if (orgRoleRepository.existsByOrganizationIdAndNameIgnoreCaseAndIdNot(orgId, trimmedName, roleId)) {
            throw new IllegalArgumentException("A role named '" + trimmedName + "' already exists in this workspace.");
        }

        java.util.Map<String, Object> before = java.util.Map.of(
                "name", role.getName(),
                "modules", role.getAllowedModules() != null ? role.getAllowedModules() : List.of(),
                "permissions", role.getPermissions() != null ? role.getPermissions() : List.of());

        role.setName(trimmedName);
        role.setDescription(cleanText(request.description()));
        role.setColor(normalizeColor(request.color()));
        role.setAllowedModules(normalizeModules(request.allowedModules()));
        if (request.permissions() != null) {
            role.setPermissions(RbacPermissions.normalize(request.permissions()));
        }
        if (request.active() != null) {
            role.setActive(request.active());
        }

        OrgRole saved = orgRoleRepository.save(role);
        auditLogService.record(orgId, "ADMIN", "ORG_ROLE", saved.getId(), saved.getName(),
                "UPDATE", "Updated role " + saved.getName(), before,
                java.util.Map.of("modules", saved.getAllowedModules(), "permissions", saved.getPermissions()));
        return mapRole(saved, userRepository.countByOrganizationIdAndOrgRoleId(orgId, saved.getId()));
    }

    @Override
    @Transactional
    public void deleteRole(Long orgId, Long roleId) {
        OrgRole role = orgRoleRepository.findByIdAndOrganizationId(roleId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found with id: " + roleId));
        long assignedCount = userRepository.countByOrganizationIdAndOrgRoleId(orgId, roleId);
        if (assignedCount > 0) {
            throw new IllegalStateException(
                    assignedCount + " team member(s) are assigned to '" + role.getName() + "'. Reassign them first.");
        }
        orgRoleRepository.delete(role);
    }

    @Override
    @Transactional(readOnly = true)
    public List<OrgUserResponse> getUsers(Long orgId) {
        return userRepository.findByOrganizationIdWithRoleOrderByFullNameAsc(orgId).stream()
                .map(this::mapUser)
                .toList();
    }

    @Override
    @Transactional
    public OrgUserResponse createUser(Long orgId, SaveOrgUserRequest request) {
        if (request.password() == null || request.password().isBlank()) {
            throw new IllegalArgumentException("Initial password is required when creating a user.");
        }
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("A user with email '" + email + "' already exists.");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        if (request.active() == null || request.active()) {
            subscriptionService.assertUserSeatAvailable(orgId);
        }

        Role systemRole = sanitizeSystemRole(request.role());
        OrgRole orgRole = resolveOrgRole(orgId, request.orgRoleId());

        User user = User.builder()
                .organization(org)
                .fullName(request.fullName().trim())
                .email(email)
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(systemRole)
                .orgRole(orgRole)
                .active(request.active() == null || request.active())
                .build();

        return mapUser(userRepository.save(user));
    }

    @Override
    @Transactional
    public OrgUserResponse updateUser(Long orgId, Long userId, SaveOrgUserRequest request, Long actorUserId) {
        User user = userRepository.findByIdAndOrganizationId(userId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));

        String email = request.email().trim().toLowerCase();
        if (!email.equalsIgnoreCase(user.getEmail()) && userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("A user with email '" + email + "' already exists.");
        }

        Role nextRole = request.role() != null ? sanitizeSystemRole(request.role()) : user.getRole();
        boolean nextActive = request.active() != null ? request.active() : user.isActive();

        if (actorUserId != null && actorUserId.equals(userId) && !nextActive) {
            throw new IllegalStateException("You cannot deactivate your own account.");
        }
        if (!user.isActive() && nextActive) {
            subscriptionService.assertUserSeatAvailable(orgId);
        }

        user.setFullName(request.fullName().trim());
        user.setEmail(email);
        user.setRole(nextRole);
        user.setOrgRole(resolveOrgRole(orgId, request.orgRoleId()));
        user.setActive(nextActive);

        if (request.password() != null && !request.password().isBlank()) {
            user.setPasswordHash(passwordEncoder.encode(request.password()));
        }

        return mapUser(userRepository.save(user));
    }

    private OrgRole resolveOrgRole(Long orgId, Long orgRoleId) {
        if (orgRoleId == null) {
            return null;
        }
        return orgRoleRepository.findByIdAndOrganizationId(orgRoleId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found with id: " + orgRoleId));
    }

    private Role sanitizeSystemRole(Role requested) {
        if (requested == null) {
            return Role.ROLE_USER;
        }
        if (requested == Role.ROLE_PLATFORM_ADMIN) {
            throw new IllegalArgumentException("Platform admin role cannot be assigned inside a workspace.");
        }
        return requested;
    }

    private String normalizeColor(String color) {
        if (color == null) return "brand";
        String c = color.trim().toLowerCase();
        return VALID_COLORS.contains(c) ? c : "brand";
    }

    private List<String> normalizeModules(List<String> modules) {
        if (modules == null) return List.of();
        return modules.stream()
                .filter(m -> m != null && !m.isBlank())
                .map(m -> m.trim().toUpperCase())
                .distinct()
                .toList();
    }

    private String cleanText(String value) {
        return value != null && !value.isBlank() ? value.trim() : null;
    }

    private OrgRoleResponse mapRole(OrgRole role, long memberCount) {
        return new OrgRoleResponse(
                role.getId(),
                role.getName(),
                role.getDescription(),
                role.getColor(),
                role.getAllowedModules() != null ? List.copyOf(role.getAllowedModules()) : List.of(),
                role.getPermissions() != null ? List.copyOf(role.getPermissions()) : List.of(),
                role.isActive(),
                memberCount
        );
    }

    private OrgUserResponse mapUser(User u) {
        OrgRole customRole = u.getOrgRole();
        boolean isAdmin = u.getRole() == Role.ROLE_ORG_ADMIN || u.getRole() == Role.ROLE_ADMIN;
        List<String> allowedModules = isAdmin
                ? null
                : (customRole != null && customRole.getAllowedModules() != null
                        ? List.copyOf(customRole.getAllowedModules())
                        : null);
        List<String> permissions = isAdmin
                ? RbacPermissions.ALL
                : (customRole != null && customRole.getPermissions() != null
                        ? List.copyOf(customRole.getPermissions())
                        : RbacPermissions.defaultsForSystemRole(u.getRole()));
        return new OrgUserResponse(
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                u.getRole(),
                customRole != null ? customRole.getId() : null,
                customRole != null ? customRole.getName() : null,
                customRole != null ? customRole.getColor() : null,
                allowedModules,
                permissions,
                u.isActive(),
                u.getCreatedAt()
        );
    }
}
