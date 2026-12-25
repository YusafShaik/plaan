package com.mandren.dto.response;

import java.time.LocalDateTime;

public record WarehouseBinResponse(
        Long id,
        Long warehouseId,
        String warehouseCode,
        String warehouseName,
        String zone,
        String rack,
        String binCode,
        String fullLocationCode,
        String description,
        boolean active,
        LocalDateTime createdAt
) {}
