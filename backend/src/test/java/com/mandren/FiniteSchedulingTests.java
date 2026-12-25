package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
public class FiniteSchedulingTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private ItemService itemService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private BomService bomService;
    @Autowired private WorkCenterService workCenterService;
    @Autowired private RoutingService routingService;
    @Autowired private ProductionOrderService productionOrderService;
    @Autowired private FiniteSchedulingService schedulingService;

    private Organization org;
    private WarehouseResponse wh;
    private ItemResponse rawSteel;
    private ItemResponse fgShaft;
    private WorkCenterResponse wcLathe;
    private WorkCenterResponse wcGrind;
    private LocalDate scheduleMonday;

    @BeforeEach
    public void setup() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        org = organizationRepository.save(Organization.builder()
                .name("Sched Org " + uid).slug("sched-" + uid)
                .country("India").baseCurrency("INR").timeZone("Asia/Kolkata").active(true).build());

        wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-PLANT", "Main Plant", "Pune", "Shop Floor", true));
        rawSteel = itemService.createItem(org.getId(), new CreateItemRequest(
                "RM-STL", "Alloy Bar", null, "Raw Materials", null, null, "Nos", null, true));
        fgShaft = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-SHF", "Precision Shaft", null, "Finished Goods", null, null, "Nos", null, true));

        wcLathe = workCenterService.create(org.getId(), new CreateWorkCenterRequest(
                "WC-CNC", "CNC Lathe", "Turning center", new BigDecimal("500"), BigDecimal.ZERO,
                1, new BigDecimal("8.00"), new BigDecimal("100.00"), null));
        wcGrind = workCenterService.create(org.getId(), new CreateWorkCenterRequest(
                "WC-GRD", "Cylindrical Grinder", "Grinding center", new BigDecimal("400"), BigDecimal.ZERO,
                1, new BigDecimal("8.00"), new BigDecimal("100.00"), null));

        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .productId(fgShaft.id())
                .outputQuantity(BigDecimal.ONE)
                .saveAndActivate(true)
                .items(List.of(BomItemRequest.builder().materialId(rawSteel.id()).quantity(BigDecimal.ONE).build()))
                .build());

        routingService.create(org.getId(), new CreateRoutingRequest(
                null, fgShaft.id(), "Standard shaft route", true, true,
                List.of(
                        new RoutingOperationRequest(10, "Rough Turning", wcLathe.id(), new BigDecimal("120"), null),
                        new RoutingOperationRequest(20, "Finish Grinding", wcGrind.id(), new BigDecimal("60"), null)
                )));

        // Pick an upcoming Monday so weekday shift logic (Mon-Sat 08:00-16:00) is deterministic
        LocalDate d = LocalDate.now().plusDays(1);
        while (d.getDayOfWeek() != DayOfWeek.MONDAY) {
            d = d.plusDays(1);
        }
        scheduleMonday = d;
    }

    @Test
    public void testAutoScheduleRespectsPrecedenceCapacityAndMaintenanceBlackout() {
        // Morning blackout 08:00 - 11:00 on WC-CNC on scheduleMonday
        schedulingService.createCalendarEntry(org.getId(), new CalendarEntryRequest(
                wcLathe.id(),
                WorkCenterCalendarEntryType.MAINTENANCE_BLACKOUT,
                "Spindle PM",
                scheduleMonday.atTime(8, 0),
                scheduleMonday.atTime(11, 0),
                null, null));

        ProductionOrderResponse mo1 = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(scheduleMonday)
                        .plannedStartDate(scheduleMonday)
                        .productId(fgShaft.id())
                        .productionQuantity(BigDecimal.ONE)
                        .sourceWarehouseId(wh.id())
                        .finishedGoodsWarehouseId(wh.id())
                        .build());

        ProductionOrderResponse mo2 = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(scheduleMonday)
                        .plannedStartDate(scheduleMonday)
                        .productId(fgShaft.id())
                        .productionQuantity(BigDecimal.ONE)
                        .sourceWarehouseId(wh.id())
                        .finishedGoodsWarehouseId(wh.id())
                        .build());

        SchedulingBoardResponse board = schedulingService.autoSchedule(org.getId(), scheduleMonday);
        Assertions.assertEquals(4, board.scheduledCount());
        Assertions.assertEquals(0, board.unscheduledCount());
        Assertions.assertEquals(0, board.conflictCount());

        SchedulingBoardResponse.ScheduledOperationBar mo1Op10 = board.operations().stream()
                .filter(o -> o.productionOrderId().equals(mo1.getId()) && o.sequenceNo() == 10)
                .findFirst().orElseThrow();
        SchedulingBoardResponse.ScheduledOperationBar mo1Op20 = board.operations().stream()
                .filter(o -> o.productionOrderId().equals(mo1.getId()) && o.sequenceNo() == 20)
                .findFirst().orElseThrow();
        SchedulingBoardResponse.ScheduledOperationBar mo2Op10 = board.operations().stream()
                .filter(o -> o.productionOrderId().equals(mo2.getId()) && o.sequenceNo() == 10)
                .findFirst().orElseThrow();

        // mo1 Op 10 skipped the 08:00-11:00 blackout -> starts at 11:00, ends at 13:00
        Assertions.assertEquals(scheduleMonday.atTime(11, 0), mo1Op10.scheduledStartAt());
        Assertions.assertEquals(scheduleMonday.atTime(13, 0), mo1Op10.scheduledEndAt());

        // mo1 Op 20 follows mo1 Op 10 -> starts at/after 13:00
        Assertions.assertFalse(mo1Op20.scheduledStartAt().isBefore(mo1Op10.scheduledEndAt()));

        // mo2 Op 10 queues finitely after mo1 Op 10 on WC-CNC -> no overlap
        Assertions.assertFalse(mo2Op10.scheduledStartAt().isBefore(mo1Op10.scheduledEndAt()));
    }

    @Test
    public void testRescheduleValidationPrecedenceBlackoutAndOverload() {
        ProductionOrderResponse mo1 = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(scheduleMonday)
                        .plannedStartDate(scheduleMonday)
                        .productId(fgShaft.id())
                        .productionQuantity(BigDecimal.ONE)
                        .sourceWarehouseId(wh.id())
                        .finishedGoodsWarehouseId(wh.id())
                        .build());

        ProductionOrderResponse mo2 = productionOrderService.createProductionOrder(org.getId(),
                CreateProductionOrderRequest.builder()
                        .orderDate(scheduleMonday)
                        .plannedStartDate(scheduleMonday)
                        .productId(fgShaft.id())
                        .productionQuantity(BigDecimal.ONE)
                        .sourceWarehouseId(wh.id())
                        .finishedGoodsWarehouseId(wh.id())
                        .build());

        SchedulingBoardResponse board = schedulingService.autoSchedule(org.getId(), scheduleMonday);

        SchedulingBoardResponse.ScheduledOperationBar mo1Op10 = board.operations().stream()
                .filter(o -> o.productionOrderId().equals(mo1.getId()) && o.sequenceNo() == 10)
                .findFirst().orElseThrow();
        SchedulingBoardResponse.ScheduledOperationBar mo1Op20 = board.operations().stream()
                .filter(o -> o.productionOrderId().equals(mo1.getId()) && o.sequenceNo() == 20)
                .findFirst().orElseThrow();
        SchedulingBoardResponse.ScheduledOperationBar mo2Op10 = board.operations().stream()
                .filter(o -> o.productionOrderId().equals(mo2.getId()) && o.sequenceNo() == 10)
                .findFirst().orElseThrow();

        // 1. Precedence violation: moving Op 20 before Op 10 ends must fail
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                schedulingService.rescheduleOperation(org.getId(), mo1Op20.id(),
                        new RescheduleOperationRequest(scheduleMonday.atTime(8, 30), null, null, false)));

        // 2. Work center overload: moving mo2 Op 10 onto mo1 Op 10 slot without allowOverload must fail
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                schedulingService.rescheduleOperation(org.getId(), mo2Op10.id(),
                        new RescheduleOperationRequest(mo1Op10.scheduledStartAt(), null, wcLathe.code(), false)));

        // 3. Move Op 20 forward first, then move Op 10 before Op 20 cleanly
        LocalDateTime nextDayMorning = scheduleMonday.plusDays(1).atTime(8, 0);
        schedulingService.rescheduleOperation(
                org.getId(),
                board.operations().stream()
                        .filter(o -> o.productionOrderId().equals(mo2.getId()) && o.sequenceNo() == 20)
                        .findFirst().orElseThrow().id(),
                new RescheduleOperationRequest(nextDayMorning.plusHours(2), null, wcGrind.code(), false));
        SchedulingBoardResponse.ScheduledOperationBar moved = schedulingService.rescheduleOperation(
                org.getId(), mo2Op10.id(),
                new RescheduleOperationRequest(nextDayMorning, null, wcLathe.code(), false));
        Assertions.assertEquals(nextDayMorning, moved.scheduledStartAt());

        // 4. ATP / CTP calculation verifies routing queue completion
        AtpCtpResponse ctp = schedulingService.calculateAtpCtp(org.getId(), fgShaft.id(), new BigDecimal("2"), scheduleMonday.plusDays(5));
        Assertions.assertFalse(ctp.availableToPromiseNow());
        Assertions.assertEquals(2, ctp.routingSteps().size());
        Assertions.assertNotNull(ctp.promisedDeliveryDate());
    }
}
