package si.plaan.dto.response;

import si.plaan.entity.ValuationMethod;

import java.math.BigDecimal;
import java.util.List;

public record InventoryValuationReportResponse(
    ValuationMethod organizationValuationMethod,
    BigDecimal totalQuantity,
    BigDecimal totalValuation,
    int itemWarehouseCount,
    List<InventoryValuationRowResponse> items
) {}
