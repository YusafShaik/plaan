package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record WarehouseBinRequest(
        @NotNull(message = "Warehouse is required")
        Long warehouseId,

        @Size(max = 50, message = "Zone cannot exceed 50 characters")
        String zone,

        @Size(max = 50, message = "Rack cannot exceed 50 characters")
        String rack,

        @NotBlank(message = "Bin code is required")
        @Size(max = 60, message = "Bin code cannot exceed 60 characters")
        String binCode,

        @Size(max = 255, message = "Description cannot exceed 255 characters")
        String description,

        Boolean active
) {}
