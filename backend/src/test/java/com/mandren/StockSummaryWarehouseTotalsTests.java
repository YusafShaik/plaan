package com.mandren;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import com.mandren.dto.response.StockOverviewItemResponse;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.WarehouseRepository;
import com.mandren.service.StockAvailabilityService;
import com.mandren.service.impl.InventoryServiceImpl;
import com.mandren.service.impl.StockSummaryReportServiceImpl;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StockSummaryWarehouseTotalsTests {

    @Test
    void groupsLotsBeforeApplyingWarehouseHoldsAndReservations() {
        var movements = mock(StockMovementRepository.class);
        var availability = mock(StockAvailabilityService.class);
        var inventory = new InventoryServiceImpl(movements, mock(ItemRepository.class),
                mock(WarehouseRepository.class), availability);
        var reports = new StockSummaryReportServiceImpl(inventory);

        when(movements.aggregateStockOverview(1L)).thenReturn(List.of(
                lot(2L, "LOT-A", 7), lot(2L, "LOT-B", 13), lot(3L, "LOT-C", 0)));
        when(availability.getHoldsMap(1L)).thenReturn(Map.of("10:2", new BigDecimal[]{
                BigDecimal.valueOf(5), BigDecimal.ONE}));
        when(availability.getReservedMap(1L)).thenReturn(Map.of("10:2", BigDecimal.valueOf(4)));

        var report = reports.getReport(1L, null, null, null, null, PageRequest.of(0, 10));
        assertEquals(2, report.rows().totalElements());
        assertEquals(0, report.summary().itemsWithNoAvailableStock());

        var warehouse = report.rows().content().getFirst();
        assertEquals(BigDecimal.valueOf(20), warehouse.onHandQuantity());
        assertEquals(BigDecimal.valueOf(5), warehouse.pendingInspectionQuantity());
        assertEquals(BigDecimal.ONE, warehouse.rejectedQuantity());
        assertEquals(BigDecimal.valueOf(10), warehouse.availableQuantity());

        String csv = new String(reports.exportCsv(1L, null, null, null, "AVAILABLE"), StandardCharsets.UTF_8);
        assertEquals(2L, csv.lines().count());
        assertTrue(csv.contains("Main 2,ea,20,5,1,10"));
    }

    private StockOverviewItemResponse lot(long warehouseId, String lot, int onHand) {
        return new StockOverviewItemResponse(10L, "IT-10", "Seal", 1L, "Component",
                warehouseId, "WH-" + warehouseId, "Main " + warehouseId, BigDecimal.valueOf(onHand), "ea", lot, null);
    }
}
