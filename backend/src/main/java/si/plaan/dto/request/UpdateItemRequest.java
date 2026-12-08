package si.plaan.dto.request;

import jakarta.validation.constraints.NotBlank;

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

    String barcode,

    String description,

    Boolean active,

    Map<String, Object> customFields
) {
    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure, String description, Boolean active) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure, null, null, null, null, description, active, null);
    }

    public UpdateItemRequest(
            String name, Long itemTypeId, String newItemTypeName, String unitOfMeasure, String description, Boolean active,
            Map<String, Object> customFields) {
        this(name, itemTypeId, newItemTypeName, unitOfMeasure, null, null, null, null, description, active, customFields);
    }
}
