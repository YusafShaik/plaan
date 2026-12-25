package com.mandren.dto.response;

import java.util.List;

public record CustomFieldDefinitionResponse(
    Long id,
    String entityType,
    String fieldKey,
    String label,
    String fieldType,
    List<String> options,
    boolean required,
    boolean showInTable,
    boolean active,
    int displayOrder
) {}
