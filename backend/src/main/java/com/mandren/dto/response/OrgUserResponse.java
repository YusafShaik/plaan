package com.mandren.dto.response;

import com.mandren.entity.Role;

import java.time.LocalDateTime;
import java.util.List;

public record OrgUserResponse(
    Long id,
    String fullName,
    String email,
    Role role,
    Long orgRoleId,
    String orgRoleName,
    String orgRoleColor,
    List<String> allowedModules,
    List<String> permissions,
    boolean active,
    LocalDateTime createdAt
) {}
