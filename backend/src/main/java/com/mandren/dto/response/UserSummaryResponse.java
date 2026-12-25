package com.mandren.dto.response;

import com.mandren.entity.Role;

import java.util.List;

public record UserSummaryResponse(
    Long id,
    String email,
    String fullName,
    Role role,
    Long organizationId,
    Long orgRoleId,
    String orgRoleName,
    List<String> allowedModules,
    List<String> permissions,
    boolean mfaEnabled
) {
    public UserSummaryResponse(
            Long id, String email, String fullName, Role role, Long organizationId,
            Long orgRoleId, String orgRoleName, List<String> allowedModules, List<String> permissions) {
        this(id, email, fullName, role, organizationId, orgRoleId, orgRoleName, allowedModules, permissions, false);
    }

    public UserSummaryResponse(Long id, String email, String fullName, Role role, Long organizationId) {
        this(id, email, fullName, role, organizationId, null, null, null, null, false);
    }
}
