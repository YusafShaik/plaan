package si.plaan.dto.response;

import si.plaan.entity.ProductionOrderStatus;

import java.math.BigDecimal;

public record LinkedProductionOrderSummary(
        Long id,
        String orderNumber,
        BigDecimal productionQuantity,
        BigDecimal receivedQuantity,
        ProductionOrderStatus status
) {}
