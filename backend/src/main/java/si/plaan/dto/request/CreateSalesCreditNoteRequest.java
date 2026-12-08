package si.plaan.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import si.plaan.entity.SalesCreditNoteStatus;

import java.time.LocalDate;
import java.util.List;

public record CreateSalesCreditNoteRequest(
    String creditNoteNumber,
    @NotNull(message = "Credit note date is required")
    LocalDate creditNoteDate,
    @NotNull(message = "Sales invoice ID is required")
    Long salesInvoiceId,
    @NotEmpty(message = "At least one return line is required")
    @Valid
    List<SalesCreditNoteItemRequest> items,
    boolean receiveStock,
    Long warehouseId,
    String reason,
    String notes,
    SalesCreditNoteStatus status
) {}
