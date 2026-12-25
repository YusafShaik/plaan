package com.mandren.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.mandren.entity.Role;

public record SaveOrgUserRequest(
    @NotBlank(message = "Full name is required")
    @Size(max = 100, message = "Full name cannot exceed 100 characters")
    String fullName,

    @NotBlank(message = "Email is required")
    @Email(message = "Provide a valid email address")
    @Size(max = 120, message = "Email cannot exceed 120 characters")
    String email,

    @Size(min = 6, max = 100, message = "Password must be at least 6 characters")
    String password,

    Role role,

    Long orgRoleId,

    Boolean active
) {}
