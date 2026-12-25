package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MaterialIssueItemRequest {

    @NotNull(message = "Material is required")
    private Long materialId;

    @NotNull(message = "Issue quantity is required")
    @DecimalMin(value = "0.0", message = "Issue quantity cannot be negative")
    private BigDecimal issueQuantity;

    private String lotCode;

    private List<String> serialNumbers;

    private Long binId;

    public MaterialIssueItemRequest(Long materialId, BigDecimal issueQuantity) {
        this(materialId, issueQuantity, null, null, null);
    }

    public MaterialIssueItemRequest(Long materialId, BigDecimal issueQuantity, String lotCode, List<String> serialNumbers) {
        this(materialId, issueQuantity, lotCode, serialNumbers, null);
    }
}
