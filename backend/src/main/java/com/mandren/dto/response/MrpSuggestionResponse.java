package com.mandren.dto.response;

import com.mandren.entity.MrpSuggestionStatus;
import com.mandren.entity.MrpSuggestionType;

import java.math.BigDecimal;
import java.time.LocalDate;

public record MrpSuggestionResponse(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        String unitOfMeasure,
        MrpSuggestionType suggestionType,
        BigDecimal grossReqQty,
        BigDecimal onHandQty,
        BigDecimal reservedQty,
        BigDecimal onOrderQty,
        BigDecimal safetyStockQty,
        BigDecimal netShortageQty,
        LocalDate requiredByDate,
        LocalDate suggestedOrderDate,
        Long preferredSupplierId,
        String preferredSupplierName,
        Integer leadTimeDays,
        MrpSuggestionStatus status,
        Long convertedRefId,
        String convertedRefNumber
) {}
