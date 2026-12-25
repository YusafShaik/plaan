package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public record SaveOrgRoleRequest(
    @NotBlank(message = "Role name is required")
    @Size(max = 80, message = "Role name cannot exceed 80 characters")
    String name,

    @Size(max = 255, message = "Description cannot exceed 255 characters")
    String description,

    String color,

    List<String> allowedModules,

    List<String> permissions,

    Boolean active
) {
    public SaveOrgRoleRequest(String name, String description, String color, List<String> allowedModules, Boolean active) {
        this(name, description, color, allowedModules, null, active);
    }
}
