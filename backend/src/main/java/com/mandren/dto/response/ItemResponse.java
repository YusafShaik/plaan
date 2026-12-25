package com.mandren.dto.response;

import com.mandren.entity.ApprovalState;
import com.mandren.entity.ItemTrackingMode;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

public record ItemResponse(
    Long id,
    String itemCode,
    String name,
    ItemTypeResponse itemType,
    String unitOfMeasure,
    String alternateUnitOfMeasure,
    BigDecimal unitsPerAlternate,
    String hsnCode,
    BigDecimal defaultGstPercent,
    String barcode,
    Long parentItemId,
    String parentItemCode,
    Map<String, Object> variantAttributes,
    int variantCount,
    String description,
    BigDecimal reorderLevel,
    BigDecimal safetyStock,
    BigDecimal maxStockLevel,
    Integer leadTimeDays,
    ItemTrackingMode trackingMode,
    boolean active,
    BigDecimal sellingPrice,
    boolean sellable,
    ApprovalState approvalState,
    Map<String, Object> customFields,
    LocalDateTime createdAt
) {}
