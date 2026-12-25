package com.mandren.dto.response;

import java.util.List;

public record OrgRoleResponse(
    Long id,
    String name,
    String description,
    String color,
    List<String> allowedModules,
    List<String> permissions,
    boolean active,
    long memberCount
) {}
