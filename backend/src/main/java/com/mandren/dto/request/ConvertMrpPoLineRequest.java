package com.mandren.dto.request;

import java.math.BigDecimal;

public record ConvertMrpPoLineRequest(
        Long suggestionId,
        Long supplierId,
        BigDecimal quantity,
        BigDecimal unitPrice,
        Long receivingWarehouseId
) {}
