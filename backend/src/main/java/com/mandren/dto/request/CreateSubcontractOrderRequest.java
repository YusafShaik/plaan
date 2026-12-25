package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateSubcontractOrderRequest(
    String jobNumber,
    @NotNull Long supplierId,
    @NotNull Long issueWarehouseId,
    @NotNull Long receiveWarehouseId,
    @NotNull LocalDate jobDate,
    LocalDate expectedReturnDate,
    String notes,
    BigDecimal serviceChargePerUnit,
    String challanNumber,
    LocalDate challanDate,
    String issuedLotNumber,
    LocalDate issuedExpiryDate,
    @NotEmpty @Valid List<SubcontractLineRequest> materials,
    @NotEmpty @Valid List<SubcontractLineRequest> outputs
) {
    public CreateSubcontractOrderRequest(
            String jobNumber, Long supplierId, Long issueWarehouseId, Long receiveWarehouseId,
            LocalDate jobDate, LocalDate expectedReturnDate, String notes,
            List<SubcontractLineRequest> materials, List<SubcontractLineRequest> outputs) {
        this(jobNumber, supplierId, issueWarehouseId, receiveWarehouseId, jobDate, expectedReturnDate,
                notes, null, null, null, null, null, materials, outputs);
    }
}
