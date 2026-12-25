package com.mandren.dto.response;

import java.time.LocalDateTime;
import java.util.List;

public record PriceListResponse(
    Long id,
    String code,
    String name,
    String notes,
    boolean active,
    int itemsCount,
    List<PriceListItemResponse> items,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
