package si.plaan.dto.request;

import jakarta.validation.constraints.NotBlank;

import java.math.BigDecimal;
import java.util.Map;

public record CreateItemRequest(
    @NotBlank(message = "Item code is required")
    String itemCode,

    @NotBlank(message = "Item name is required")
    String name,

    Long itemTypeId,

    String newItemTypeName,

    Long prefixId,

    String newPrefix,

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
    public CreateItemRequest(
            String itemCode, String name, Long itemTypeId, String newItemTypeName,
            Long prefixId, String newPrefix, String unitOfMeasure, String description, Boolean active) {
        this(itemCode, name, itemTypeId, newItemTypeName, prefixId, newPrefix, unitOfMeasure,
                null, null, null, null, description, active, null);
    }

    public CreateItemRequest(
            String itemCode, String name, Long itemTypeId, String newItemTypeName,
            Long prefixId, String newPrefix, String unitOfMeasure, String description, Boolean active,
            Map<String, Object> customFields) {
        this(itemCode, name, itemTypeId, newItemTypeName, prefixId, newPrefix, unitOfMeasure,
                null, null, null, null, description, active, customFields);
    }
}
