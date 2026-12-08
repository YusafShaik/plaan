package si.plaan.dto.response;

import java.math.BigDecimal;

public record SalesCreditNoteItemResponse(
    Long id,
    Long salesInvoiceItemId,
    Long itemId,
    String itemCode,
    String itemName,
    String unitOfMeasure,
    BigDecimal quantity,
    BigDecimal unitPrice,
    BigDecimal lineAmount
) {}
