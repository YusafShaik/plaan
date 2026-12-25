package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import com.mandren.entity.ItemTrackingMode;

import java.math.BigDecimal;
import java.util.Map;

public record UpdateItemRequest(
    @NotBlank(message = "Item name is required")
    String name,

    Long itemTypeId,

    String newItemTypeName,

    @NotBlank(message = "Unit of measure is required")
    String unitOfMeasure,

    String alternateUnitOfMeasure,

    BigDecimal unitsPerAlternate,

    String hsnCode,

    BigDecimal defaultGstPercent,

    String barcode,

    String description,

    BigDecimal reorderLevel,

    BigDecimal safetyStock,

    BigDecimal maxStockLevel,

    Integer leadTimeDays,

    Boolean active,

    Map<String, Object> customFields,

    ItemTrackingMode trackingMode,

    BigDecimal sellingPrice,

    Boolean sellable
) {
    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure,
            String alternateUnitOfMeasure, BigDecimal unitsPerAlternate,
            String hsnCode, BigDecimal defaultGstPercent, String barcode,
            String description, BigDecimal reorderLevel, BigDecimal safetyStock,
            BigDecimal maxStockLevel, Integer leadTimeDays,
            Boolean active, Map<String, Object> customFields, ItemTrackingMode trackingMode) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure,
                alternateUnitOfMeasure, unitsPerAlternate, hsnCode, defaultGstPercent, barcode,
                description, reorderLevel, safetyStock, maxStockLevel, leadTimeDays,
                active, customFields, trackingMode, null, null);
    }
    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure,
            String alternateUnitOfMeasure, BigDecimal unitsPerAlternate,
            String hsnCode, BigDecimal defaultGstPercent, String barcode,
            String description, BigDecimal reorderLevel, BigDecimal safetyStock,
            BigDecimal maxStockLevel, Integer leadTimeDays,
            Boolean active, Map<String, Object> customFields) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure,
                alternateUnitOfMeasure, unitsPerAlternate, hsnCode, defaultGstPercent, barcode,
                description, reorderLevel, safetyStock, maxStockLevel, leadTimeDays,
                active, customFields, null);
    }
    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure,
            String alternateUnitOfMeasure, BigDecimal unitsPerAlternate,
            String hsnCode, BigDecimal defaultGstPercent, String barcode,
            String description, Boolean active, Map<String, Object> customFields) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure,
                alternateUnitOfMeasure, unitsPerAlternate, hsnCode, defaultGstPercent, barcode,
                description, null, null, null, null, active, customFields);
    }

    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure,
            String alternateUnitOfMeasure, BigDecimal unitsPerAlternate,
            String hsnCode, String barcode, String description, Boolean active,
            Map<String, Object> customFields) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure,
                alternateUnitOfMeasure, unitsPerAlternate, hsnCode, null, barcode, description,
                null, null, null, null, active, customFields);
    }

    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure, String description, Boolean active) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure, null, null, null, null, null, description,
                null, null, null, null, active, null);
    }

    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure, String description, Boolean active,
            Map<String, Object> customFields) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure, null, null, null, null, null, description,
                null, null, null, null, active, customFields);
    }
}
