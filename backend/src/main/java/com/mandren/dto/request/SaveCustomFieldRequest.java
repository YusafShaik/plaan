package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;

import java.util.List;

public record SaveCustomFieldRequest(
    @NotBlank(message = "Entity type is required")
    String entityType,

    @NotBlank(message = "Field key is required")
    String fieldKey,

    @NotBlank(message = "Field label is required")
    String label,

    @NotBlank(message = "Field type is required")
    String fieldType,

    List<String> options,

    Boolean required,

    Boolean showInTable,

    Boolean active,

    Integer displayOrder
) {}
