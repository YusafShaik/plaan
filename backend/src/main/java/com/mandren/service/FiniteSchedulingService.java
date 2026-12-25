package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CalendarEntryRequest;
import com.mandren.dto.request.RescheduleOperationRequest;
import com.mandren.dto.response.AtpCtpResponse;
import com.mandren.dto.response.SchedulingBoardResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class FiniteSchedulingService {

    private static final List<ProductionOrderStatus> OPEN_MO_STATUSES = List.of(
            ProductionOrderStatus.DRAFT,
            ProductionOrderStatus.RELEASED,
            ProductionOrderStatus.IN_PROGRESS
    );

    private static final List<MaintenanceWorkOrderStatus> ACTIVE_MWO_STATUSES = List.of(
            MaintenanceWorkOrderStatus.OPEN,
            MaintenanceWorkOrderStatus.IN_PROGRESS
    );

    private final WorkCenterRepository workCenterRepository;
    private final WorkCenterCalendarRepository calendarRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final ProductionOrderOperationRepository operationRepository;
    private final MaintenanceWorkOrderRepository maintenanceWorkOrderRepository;
    private final MaintenancePlanRepository maintenancePlanRepository;
    private final OrganizationRepository organizationRepository;
    private final ItemRepository itemRepository;
    private final RoutingRepository routingRepository;
    private final WarehouseRepository warehouseRepository;
    private final StockAvailabilityService stockAvailabilityService;

    private record Interval(LocalDateTime start, LocalDateTime end, String label) {}

    @Transactional(readOnly = true)
    public SchedulingBoardResponse getBoard(Long orgId, LocalDate fromDate, LocalDate toDate) {
        requireOrg(orgId);
        LocalDate start = fromDate != null ? fromDate : LocalDate.now();
        LocalDate end = toDate != null && !toDate.isBefore(start) ? toDate : start.plusDays(13);

        List<WorkCenter> workCenters = workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId);
        List<WorkCenterCalendar> calendarEntries = calendarRepository.findByOrganizationIdAndActiveTrueOrderByStartAtAscIdAsc(orgId);
        List<ProductionOrder> openOrders = productionOrderRepository.findByOrganizationIdAndStatusIn(orgId, OPEN_MO_STATUSES);

        List<SchedulingBoardResponse.BlackoutBlock> blackoutBlocks = buildBlackoutBlocks(orgId, workCenters, calendarEntries, start, end);
        Map<String, List<Interval>> blackoutsByWc = groupBlackoutsByWorkCenter(workCenters, blackoutBlocks);

        List<ProductionOrderOperation> allOps = new ArrayList<>();
        for (ProductionOrder mo : openOrders) {
            if (mo.getOperations() != null) {
                allOps.addAll(mo.getOperations());
            }
        }
        allOps.sort(Comparator.comparing((ProductionOrderOperation o) -> o.getProductionOrder().getOrderDate())
                .thenComparing(o -> o.getProductionOrder().getId())
                .thenComparingInt(ProductionOrderOperation::getSequenceNo));

        Map<Long, List<ProductionOrderOperation>> opsByMo = new LinkedHashMap<>();
        for (ProductionOrderOperation op : allOps) {
            opsByMo.computeIfAbsent(op.getProductionOrder().getId(), k -> new ArrayList<>()).add(op);
        }

        // Precompute conflicts & utilization per work center
        Map<String, Long> scheduledMinsByWc = new HashMap<>();
        int scheduledCount = 0;
        int unscheduledCount = 0;
        int conflictCount = 0;

        List<SchedulingBoardResponse.ScheduledOperationBar> bars = new ArrayList<>(allOps.size());
        for (ProductionOrderOperation op : allOps) {
            ProductionOrder mo = op.getProductionOrder();
            WorkCenter wc = findWorkCenter(workCenters, op.getWorkCenterCode());
            long dur = computeDurationMinutes(op, wc);

            Long predId = null;
            List<ProductionOrderOperation> siblings = opsByMo.getOrDefault(mo.getId(), List.of());
            for (ProductionOrderOperation sib : siblings) {
                if (sib.getSequenceNo() < op.getSequenceNo()) {
                    predId = sib.getId();
                }
            }

            boolean hasConflict = false;
            boolean hasBlackoutOverlap = false;
            if (op.getScheduledStartAt() != null && op.getScheduledEndAt() != null) {
                scheduledCount++;
                String wcKey = normalizeCode(op.getWorkCenterCode());
                for (ProductionOrderOperation other : allOps) {
                    if (other.getId().equals(op.getId())) continue;
                    if (other.getScheduledStartAt() == null || other.getScheduledEndAt() == null) continue;
                    if (wcKey.equals(normalizeCode(other.getWorkCenterCode()))
                            && overlaps(op.getScheduledStartAt(), op.getScheduledEndAt(), other.getScheduledStartAt(), other.getScheduledEndAt())) {
                        hasConflict = true;
                        break;
                    }
                }
                List<Interval> wcBlackouts = blackoutsByWc.getOrDefault(wcKey, List.of());
                for (Interval blk : wcBlackouts) {
                    if (overlaps(op.getScheduledStartAt(), op.getScheduledEndAt(), blk.start(), blk.end())) {
                        hasBlackoutOverlap = true;
                        break;
                    }
                }
                if (hasConflict || hasBlackoutOverlap) {
                    conflictCount++;
                }

                // Accumulate scheduled minutes falling within [start, end]
                LocalDateTime wStart = start.atStartOfDay();
                LocalDateTime wEnd = end.plusDays(1).atStartOfDay();
                LocalDateTime ovStart = op.getScheduledStartAt().isAfter(wStart) ? op.getScheduledStartAt() : wStart;
                LocalDateTime ovEnd = op.getScheduledEndAt().isBefore(wEnd) ? op.getScheduledEndAt() : wEnd;
                if (ovEnd.isAfter(ovStart)) {
                    scheduledMinsByWc.merge(wcKey, Duration.between(ovStart, ovEnd).toMinutes(), Long::sum);
                }
            } else {
                unscheduledCount++;
            }

            bars.add(new SchedulingBoardResponse.ScheduledOperationBar(
                    op.getId(),
                    mo.getId(),
                    mo.getOrderNumber(),
                    mo.getStatus().name(),
                    mo.getProduct().getItemCode(),
                    mo.getProduct().getName(),
                    mo.getProductionQuantity(),
                    op.getSequenceNo(),
                    op.getOperationName(),
                    op.getWorkCenterCode(),
                    op.getWorkCenterName(),
                    op.getStatus().name(),
                    dur,
                    op.getScheduledStartAt(),
                    op.getScheduledEndAt(),
                    predId,
                    hasConflict,
                    hasBlackoutOverlap
            ));
        }

        long windowDays = Duration.between(start.atStartOfDay(), end.plusDays(1).atStartOfDay()).toDays();
        long workingDays = Math.max(1, countWorkingDays(start, end));

        List<SchedulingBoardResponse.WorkCenterLane> lanes = new ArrayList<>(workCenters.size());
        for (WorkCenter wc : workCenters) {
            int shifts = wc.getShiftsPerDay() != null && wc.getShiftsPerDay() > 0 ? wc.getShiftsPerDay() : 1;
            BigDecimal hours = wc.getHoursPerShift() != null && wc.getHoursPerShift().compareTo(BigDecimal.ZERO) > 0
                    ? wc.getHoursPerShift()
                    : new BigDecimal("8.00");
            BigDecimal eff = wc.getEfficiencyPercent() != null ? wc.getEfficiencyPercent() : new BigDecimal("100.00");
            BigDecimal dailyCap = hours.multiply(BigDecimal.valueOf(shifts)).min(new BigDecimal("24.00")).setScale(2, RoundingMode.HALF_UP);
            long totalCapMins = Math.round(dailyCap.doubleValue() * 60.0 * workingDays);
            long usedMins = scheduledMinsByWc.getOrDefault(normalizeCode(wc.getCode()), 0L);
            double utilPct = totalCapMins > 0 ? Math.min(200.0, Math.round((usedMins * 1000.0) / totalCapMins) / 10.0) : 0.0;

            lanes.add(new SchedulingBoardResponse.WorkCenterLane(
                    wc.getId(),
                    wc.getCode(),
                    wc.getName(),
                    shifts,
                    hours,
                    eff,
                    dailyCap,
                    wc.getEquipment() != null ? wc.getEquipment().getEquipmentCode() : null,
                    wc.getEquipment() != null ? wc.getEquipment().getEquipmentName() : null,
                    utilPct
            ));
        }

        return new SchedulingBoardResponse(
                start,
                end,
                lanes,
                bars,
                blackoutBlocks,
                scheduledCount,
                unscheduledCount,
                conflictCount
        );
    }

    @Transactional
    public SchedulingBoardResponse autoSchedule(Long orgId, LocalDate fromDate) {
        requireOrg(orgId);
        LocalDate start = fromDate != null ? fromDate : LocalDate.now();
        LocalDate horizonEnd = start.plusDays(90);

        List<WorkCenter> workCenters = workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId);
        List<WorkCenterCalendar> calendarEntries = calendarRepository.findByOrganizationIdAndActiveTrueOrderByStartAtAscIdAsc(orgId);
        List<ProductionOrder> openOrders = productionOrderRepository.findByOrganizationIdAndStatusIn(orgId, OPEN_MO_STATUSES);

        openOrders.sort(Comparator.comparing((ProductionOrder o) -> o.getPlannedStartDate() != null ? o.getPlannedStartDate() : o.getOrderDate())
                .thenComparing(ProductionOrder::getId));

        List<SchedulingBoardResponse.BlackoutBlock> blackoutBlocks = buildBlackoutBlocks(orgId, workCenters, calendarEntries, start, horizonEnd);
        Map<String, List<Interval>> blackoutsByWc = groupBlackoutsByWorkCenter(workCenters, blackoutBlocks);
        Map<String, List<Interval>> shiftOverridesByWc = groupShiftOverrides(workCenters, calendarEntries);

        // Seed busy slots with COMPLETED / already fixed operations that won't be repacked
        Map<String, List<Interval>> bookedByWc = new HashMap<>();
        for (ProductionOrder mo : openOrders) {
            for (ProductionOrderOperation op : mo.getOperations()) {
                if (op.getStatus() == ProductionOrderOperationStatus.COMPLETED
                        && op.getScheduledStartAt() != null && op.getScheduledEndAt() != null) {
                    bookedByWc.computeIfAbsent(normalizeCode(op.getWorkCenterCode()), k -> new ArrayList<>())
                            .add(new Interval(op.getScheduledStartAt(), op.getScheduledEndAt(), mo.getOrderNumber()));
                }
            }
        }

        for (ProductionOrder mo : openOrders) {
            List<ProductionOrderOperation> ops = new ArrayList<>(mo.getOperations());
            ops.sort(Comparator.comparingInt(ProductionOrderOperation::getSequenceNo));
            LocalDate baselineDate = (mo.getPlannedStartDate() != null && !mo.getPlannedStartDate().isBefore(start))
                    ? mo.getPlannedStartDate()
                    : start;
            LocalDateTime cursor = baselineDate.atTime(8, 0);

            for (ProductionOrderOperation op : ops) {
                if (op.getStatus() == ProductionOrderOperationStatus.COMPLETED) {
                    if (op.getScheduledEndAt() != null && op.getScheduledEndAt().isAfter(cursor)) {
                        cursor = op.getScheduledEndAt();
                    }
                    continue;
                }

                WorkCenter wc = findWorkCenter(workCenters, op.getWorkCenterCode());
                String wcKey = normalizeCode(op.getWorkCenterCode());
                long durMinutes = computeDurationMinutes(op, wc);

                Interval slot = packForwardSlot(
                        wc,
                        cursor,
                        durMinutes,
                        start,
                        horizonEnd,
                        blackoutsByWc.getOrDefault(wcKey, List.of()),
                        bookedByWc.getOrDefault(wcKey, List.of()),
                        shiftOverridesByWc.getOrDefault(wcKey, List.of()),
                        mo.getOrderNumber() + " Op " + op.getSequenceNo()
                );

                op.setScheduledStartAt(slot.start());
                op.setScheduledEndAt(slot.end());
                operationRepository.save(op);

                bookedByWc.computeIfAbsent(wcKey, k -> new ArrayList<>()).add(slot);
                cursor = slot.end();
            }
        }

        return getBoard(orgId, start, start.plusDays(13));
    }

    @Transactional
    public SchedulingBoardResponse.ScheduledOperationBar rescheduleOperation(
            Long orgId, Long operationId, RescheduleOperationRequest request) {
        requireOrg(orgId);
        ProductionOrderOperation op = operationRepository.findByIdAndProductionOrder_Organization_Id(operationId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order operation not found with id: " + operationId));

        if (op.getStatus() == ProductionOrderOperationStatus.COMPLETED) {
            throw new IllegalStateException("Completed operations cannot be rescheduled.");
        }

        List<WorkCenter> workCenters = workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId);
        String targetWcCode = (request.workCenterCode() != null && !request.workCenterCode().isBlank())
                ? request.workCenterCode().trim()
                : op.getWorkCenterCode();
        WorkCenter targetWc = findWorkCenter(workCenters, targetWcCode);
        if (request.workCenterCode() != null && !request.workCenterCode().isBlank() && targetWc == null) {
            throw new ResourceNotFoundException("Work center not found with code: " + targetWcCode);
        }

        long defaultDur = computeDurationMinutes(op, targetWc);
        LocalDateTime newStart = request.scheduledStartAt();
        LocalDateTime newEnd = request.scheduledEndAt() != null
                ? request.scheduledEndAt()
                : newStart.plusMinutes(defaultDur);
        if (!newEnd.isAfter(newStart)) {
            throw new IllegalArgumentException("Scheduled end time must be after start time.");
        }

        // 1. Validate routing precedence within the Production Order
        ProductionOrder mo = op.getProductionOrder();
        for (ProductionOrderOperation sib : mo.getOperations()) {
            if (sib.getId().equals(op.getId())) continue;
            if (sib.getSequenceNo() < op.getSequenceNo()
                    && sib.getScheduledEndAt() != null
                    && newStart.isBefore(sib.getScheduledEndAt())) {
                throw new IllegalArgumentException(String.format(
                        "Operation precedence conflict: Op %d (%s) finishes at %s, so Op %d cannot start at %s.",
                        sib.getSequenceNo(), sib.getOperationName(), sib.getScheduledEndAt(),
                        op.getSequenceNo(), newStart));
            }
            if (sib.getSequenceNo() > op.getSequenceNo()
                    && sib.getScheduledStartAt() != null
                    && newEnd.isAfter(sib.getScheduledStartAt())) {
                throw new IllegalArgumentException(String.format(
                        "Operation precedence conflict: Op %d (%s) starts at %s, so Op %d cannot end at %s.",
                        sib.getSequenceNo(), sib.getOperationName(), sib.getScheduledStartAt(),
                        op.getSequenceNo(), newEnd));
            }
        }

        // 2. Validate planned blackout & maintenance downtime windows
        List<WorkCenterCalendar> calendarEntries = calendarRepository.findByOrganizationIdAndActiveTrueOrderByStartAtAscIdAsc(orgId);
        List<SchedulingBoardResponse.BlackoutBlock> blackouts = buildBlackoutBlocks(
                orgId, workCenters, calendarEntries,
                newStart.toLocalDate().minusDays(1), newEnd.toLocalDate().plusDays(1));
        String targetWcKey = normalizeCode(targetWcCode);
        for (SchedulingBoardResponse.BlackoutBlock blk : blackouts) {
            if ((blk.workCenterCode() == null || normalizeCode(blk.workCenterCode()).equals(targetWcKey))
                    && overlaps(newStart, newEnd, blk.startAt(), blk.endAt())) {
                throw new IllegalArgumentException(
                        "Cannot schedule during planned blackout / maintenance window '" + blk.title()
                                + "' (" + blk.startAt() + " to " + blk.endAt() + ").");
            }
        }

        // 3. Validate Work Center finite capacity overload
        boolean hasConflict = false;
        List<ProductionOrderOperation> allOrgOps = operationRepository.findByProductionOrder_Organization_Id(orgId);
        for (ProductionOrderOperation other : allOrgOps) {
            if (other.getId().equals(op.getId())) continue;
            if (other.getProductionOrder().getStatus() == ProductionOrderStatus.CANCELLED
                    || other.getProductionOrder().getStatus() == ProductionOrderStatus.CLOSED) continue;
            if (other.getScheduledStartAt() == null || other.getScheduledEndAt() == null) continue;
            if (targetWcKey.equals(normalizeCode(other.getWorkCenterCode()))
                    && overlaps(newStart, newEnd, other.getScheduledStartAt(), other.getScheduledEndAt())) {
                if (!request.allowOverload()) {
                    throw new IllegalArgumentException(String.format(
                            "Work center %s overload: overlaps %s Op %d (%s) from %s to %s.",
                            targetWcCode,
                            other.getProductionOrder().getOrderNumber(),
                            other.getSequenceNo(),
                            other.getOperationName(),
                            other.getScheduledStartAt(),
                            other.getScheduledEndAt()));
                }
                hasConflict = true;
            }
        }

        if (targetWc != null) {
            op.setWorkCenterCode(targetWc.getCode());
            op.setWorkCenterName(targetWc.getName());
        }
        op.setScheduledStartAt(newStart);
        op.setScheduledEndAt(newEnd);
        operationRepository.save(op);

        return new SchedulingBoardResponse.ScheduledOperationBar(
                op.getId(),
                mo.getId(),
                mo.getOrderNumber(),
                mo.getStatus().name(),
                mo.getProduct().getItemCode(),
                mo.getProduct().getName(),
                mo.getProductionQuantity(),
                op.getSequenceNo(),
                op.getOperationName(),
                op.getWorkCenterCode(),
                op.getWorkCenterName(),
                op.getStatus().name(),
                Duration.between(newStart, newEnd).toMinutes(),
                op.getScheduledStartAt(),
                op.getScheduledEndAt(),
                null,
                hasConflict,
                false
        );
    }

    @Transactional(readOnly = true)
    public AtpCtpResponse calculateAtpCtp(Long orgId, Long itemId, BigDecimal quantity, LocalDate requestedDate) {
        requireOrg(orgId);
        Item item = itemRepository.findByIdAndOrganizationId(itemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemId));
        BigDecimal reqQty = quantity != null && quantity.compareTo(BigDecimal.ZERO) > 0 ? quantity : BigDecimal.ONE;

        List<Warehouse> activeWarehouses = warehouseRepository.findAll(
                (r, q, cb) -> cb.and(cb.equal(r.get("organization").get("id"), orgId), cb.isTrue(r.get("active"))));
        BigDecimal availableStock = BigDecimal.ZERO;
        for (Warehouse wh : activeWarehouses) {
            availableStock = availableStock.add(stockAvailabilityService.getAvailable(orgId, itemId, wh.getId()));
        }
        BigDecimal netToProduce = reqQty.subtract(availableStock).max(BigDecimal.ZERO);

        if (netToProduce.compareTo(BigDecimal.ZERO) == 0) {
            LocalDateTime now = LocalDateTime.now();
            LocalDate promised = LocalDate.now();
            boolean meets = requestedDate == null || !promised.isAfter(requestedDate);
            return new AtpCtpResponse(
                    item.getId(), item.getItemCode(), item.getName(),
                    reqQty, availableStock, BigDecimal.ZERO, true,
                    now, promised, requestedDate, meets, null, List.of());
        }

        Optional<Routing> routingOpt = routingRepository.findByOrganizationIdAndProductIdAndStatus(orgId, itemId, RoutingStatus.ACTIVE);
        LocalDate start = LocalDate.now();
        LocalDate horizonEnd = start.plusDays(90);

        if (routingOpt.isEmpty() || routingOpt.get().getOperations().isEmpty()) {
            int leadDays = item.getLeadTimeDays() != null ? Math.max(1, item.getLeadTimeDays()) : 3;
            LocalDateTime estEnd = start.plusDays(leadDays).atTime(17, 0);
            LocalDate promised = estEnd.toLocalDate();
            boolean meets = requestedDate == null || !promised.isAfter(requestedDate);
            return new AtpCtpResponse(
                    item.getId(), item.getItemCode(), item.getName(),
                    reqQty, availableStock, netToProduce, false,
                    estEnd, promised, requestedDate, meets, null, List.of());
        }

        List<WorkCenter> workCenters = workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId);
        List<WorkCenterCalendar> calendarEntries = calendarRepository.findByOrganizationIdAndActiveTrueOrderByStartAtAscIdAsc(orgId);
        List<ProductionOrder> openOrders = productionOrderRepository.findByOrganizationIdAndStatusIn(orgId, OPEN_MO_STATUSES);

        List<SchedulingBoardResponse.BlackoutBlock> blackoutBlocks = buildBlackoutBlocks(orgId, workCenters, calendarEntries, start, horizonEnd);
        Map<String, List<Interval>> blackoutsByWc = groupBlackoutsByWorkCenter(workCenters, blackoutBlocks);
        Map<String, List<Interval>> shiftOverridesByWc = groupShiftOverrides(workCenters, calendarEntries);

        Map<String, List<Interval>> bookedByWc = new HashMap<>();
        for (ProductionOrder mo : openOrders) {
            for (ProductionOrderOperation op : mo.getOperations()) {
                if (op.getScheduledStartAt() != null && op.getScheduledEndAt() != null) {
                    bookedByWc.computeIfAbsent(normalizeCode(op.getWorkCenterCode()), k -> new ArrayList<>())
                            .add(new Interval(op.getScheduledStartAt(), op.getScheduledEndAt(), mo.getOrderNumber()));
                }
            }
        }

        List<RoutingOperation> steps = new ArrayList<>(routingOpt.get().getOperations());
        steps.sort(Comparator.comparingInt(RoutingOperation::getSequenceNo));
        LocalDateTime cursor = start.atTime(8, 0);
        List<AtpCtpResponse.RoutingSlotEstimate> stepEstimates = new ArrayList<>(steps.size());
        String bottleneckWc = null;
        long maxDur = -1;

        for (RoutingOperation step : steps) {
            WorkCenter wc = step.getWorkCenter();
            double std = step.getStandardMinutes() != null ? step.getStandardMinutes().doubleValue() : 60.0;
            double eff = wc != null && wc.getEfficiencyPercent() != null && wc.getEfficiencyPercent().doubleValue() > 0
                    ? wc.getEfficiencyPercent().doubleValue() : 100.0;
            long dur = Math.max(30L, Math.round(std * netToProduce.doubleValue() * 100.0 / eff));
            String wcKey = normalizeCode(wc != null ? wc.getCode() : "");

            Interval slot = packForwardSlot(
                    wc,
                    cursor,
                    dur,
                    start,
                    horizonEnd,
                    blackoutsByWc.getOrDefault(wcKey, List.of()),
                    bookedByWc.getOrDefault(wcKey, List.of()),
                    shiftOverridesByWc.getOrDefault(wcKey, List.of()),
                    "CTP"
            );
            bookedByWc.computeIfAbsent(wcKey, k -> new ArrayList<>()).add(slot);
            cursor = slot.end();
            if (dur > maxDur && wc != null) {
                maxDur = dur;
                bottleneckWc = wc.getCode();
            }
            stepEstimates.add(new AtpCtpResponse.RoutingSlotEstimate(
                    step.getSequenceNo(),
                    step.getOperationName(),
                    wc != null ? wc.getCode() : "UNASSIGNED",
                    dur,
                    slot.start(),
                    slot.end()
            ));
        }

        LocalDate promised = cursor.toLocalDate();
        boolean meets = requestedDate == null || !promised.isAfter(requestedDate);
        return new AtpCtpResponse(
                item.getId(), item.getItemCode(), item.getName(),
                reqQty, availableStock, netToProduce, false,
                cursor, promised, requestedDate, meets, bottleneckWc, stepEstimates);
    }

    @Transactional
    public SchedulingBoardResponse.BlackoutBlock createCalendarEntry(Long orgId, CalendarEntryRequest request) {
        requireOrg(orgId);
        if (!request.endAt().isAfter(request.startAt())) {
            throw new IllegalArgumentException("End time must be after start time.");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        WorkCenter wc = null;
        if (request.workCenterId() != null) {
            wc = workCenterRepository.findByIdAndOrganizationId(request.workCenterId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Work center not found with id: " + request.workCenterId()));
        }

        WorkCenterCalendar saved = calendarRepository.save(WorkCenterCalendar.builder()
                .organization(org)
                .workCenter(wc)
                .entryType(request.entryType())
                .title(request.title().trim())
                .startAt(request.startAt())
                .endAt(request.endAt())
                .workdayStartHour(request.workdayStartHour() != null ? request.workdayStartHour() : 8)
                .workdayEndHour(request.workdayEndHour() != null ? request.workdayEndHour() : 17)
                .active(true)
                .build());

        return new SchedulingBoardResponse.BlackoutBlock(
                "CAL-" + saved.getId(),
                saved.getId(),
                "CALENDAR",
                saved.getEntryType(),
                wc != null ? wc.getCode() : null,
                saved.getTitle(),
                saved.getStartAt(),
                saved.getEndAt(),
                true
        );
    }

    @Transactional
    public void deleteCalendarEntry(Long orgId, Long calendarId) {
        requireOrg(orgId);
        WorkCenterCalendar entry = calendarRepository.findByIdAndOrganizationId(calendarId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Calendar entry not found with id: " + calendarId));
        calendarRepository.delete(entry);
    }

    private List<SchedulingBoardResponse.BlackoutBlock> buildBlackoutBlocks(
            Long orgId,
            List<WorkCenter> workCenters,
            List<WorkCenterCalendar> calendarEntries,
            LocalDate fromDate,
            LocalDate toDate) {
        List<SchedulingBoardResponse.BlackoutBlock> blocks = new ArrayList<>();
        LocalDateTime winStart = fromDate.atStartOfDay();
        LocalDateTime winEnd = toDate.plusDays(1).atStartOfDay();

        for (WorkCenterCalendar c : calendarEntries) {
            if (c.getEntryType() == WorkCenterCalendarEntryType.SHIFT_OVERRIDE) continue;
            if (!overlaps(c.getStartAt(), c.getEndAt(), winStart, winEnd)) continue;
            blocks.add(new SchedulingBoardResponse.BlackoutBlock(
                    "CAL-" + c.getId(),
                    c.getId(),
                    "CALENDAR",
                    c.getEntryType(),
                    c.getWorkCenter() != null ? c.getWorkCenter().getCode() : null,
                    c.getTitle(),
                    c.getStartAt(),
                    c.getEndAt(),
                    true
            ));
        }

        // Import Equipment maintenance blackouts (active MWO & upcoming PM plans) for linked Work Centers
        for (WorkCenter wc : workCenters) {
            if (wc.getEquipment() == null) continue;
            Long eqId = wc.getEquipment().getId();
            for (MaintenanceWorkOrder mwo : maintenanceWorkOrderRepository
                    .findByOrganizationIdAndEquipmentIdAndMaintenanceTypeAndStatusIn(
                            orgId, eqId, MaintenanceWorkOrderType.BREAKDOWN, ACTIVE_MWO_STATUSES)) {
                LocalDateTime st = mwo.getActualStartAt() != null ? mwo.getActualStartAt()
                        : (mwo.getBreakdownDate() != null
                                ? mwo.getBreakdownDate().atTime(mwo.getBreakdownTime() != null ? mwo.getBreakdownTime() : LocalTime.of(8, 0))
                                : mwo.getWorkOrderDate().atTime(8, 0));
                LocalDateTime en = mwo.getActualEndAt() != null ? mwo.getActualEndAt() : st.plusHours(8);
                if (overlaps(st, en, winStart, winEnd)) {
                    blocks.add(new SchedulingBoardResponse.BlackoutBlock(
                            "MWO-" + mwo.getId() + "-" + wc.getCode(),
                            null,
                            "MAINTENANCE_WORK_ORDER",
                            WorkCenterCalendarEntryType.MAINTENANCE_BLACKOUT,
                            wc.getCode(),
                            "Maintenance: " + mwo.getActivityName(),
                            st,
                            en,
                            false
                    ));
                }
            }

            for (MaintenanceWorkOrder pmMwo : maintenanceWorkOrderRepository
                    .findByOrganizationIdAndEquipmentIdAndMaintenanceTypeAndStatusIn(
                            orgId, eqId, MaintenanceWorkOrderType.PREVENTIVE, ACTIVE_MWO_STATUSES)) {
                LocalDateTime st = pmMwo.getWorkOrderDate().atTime(8, 0);
                LocalDateTime en = st.plusHours(4);
                if (overlaps(st, en, winStart, winEnd)) {
                    blocks.add(new SchedulingBoardResponse.BlackoutBlock(
                            "PMWO-" + pmMwo.getId() + "-" + wc.getCode(),
                            null,
                            "PREVENTIVE_WO",
                            WorkCenterCalendarEntryType.MAINTENANCE_BLACKOUT,
                            wc.getCode(),
                            "PM: " + pmMwo.getActivityName(),
                            st,
                            en,
                            false
                    ));
                }
            }

            for (MaintenancePlan plan : maintenancePlanRepository
                    .findByOrganizationIdAndEquipmentIdOrderByNextDueDateAsc(orgId, eqId)) {
                if (plan.getStatus() != MaintenancePlanStatus.ACTIVE) continue;
                LocalDateTime st = plan.getNextDueDate().atTime(8, 0);
                LocalDateTime en = st.plusHours(4);
                if (overlaps(st, en, winStart, winEnd)) {
                    blocks.add(new SchedulingBoardResponse.BlackoutBlock(
                            "MP-" + plan.getId() + "-" + wc.getCode(),
                            null,
                            "MAINTENANCE_PLAN",
                            WorkCenterCalendarEntryType.MAINTENANCE_BLACKOUT,
                            wc.getCode(),
                            "PM Plan: " + plan.getPlanName(),
                            st,
                            en,
                            false
                    ));
                }
            }
        }
        return blocks;
    }

    private Interval packForwardSlot(
            WorkCenter wc,
            LocalDateTime earliestStart,
            long durationMinutes,
            LocalDate startDate,
            LocalDate horizonEnd,
            List<Interval> blackouts,
            List<Interval> busyIntervals,
            List<Interval> shiftOverrides,
            String label) {

        List<Interval> obstacles = new ArrayList<>(blackouts.size() + busyIntervals.size());
        obstacles.addAll(blackouts);
        obstacles.addAll(busyIntervals);
        obstacles.sort(Comparator.comparing(Interval::start));

        LocalDate cursorDay = earliestStart.toLocalDate().isAfter(startDate)
                ? earliestStart.toLocalDate()
                : startDate;

        List<Interval> allFreeSlots = new ArrayList<>();
        while (!cursorDay.isAfter(horizonEnd)) {
            Interval dayShift = resolveDailyShift(wc, cursorDay, shiftOverrides);
            if (dayShift != null) {
                LocalDateTime effStart = dayShift.start().isAfter(earliestStart) ? dayShift.start() : earliestStart;
                if (dayShift.end().isAfter(effStart)) {
                    List<Interval> freeOnDay = subtractObstacles(effStart, dayShift.end(), obstacles);
                    for (Interval free : freeOnDay) {
                        if (Duration.between(free.start(), free.end()).toMinutes() >= durationMinutes) {
                            return new Interval(free.start(), free.start().plusMinutes(durationMinutes), label);
                        }
                        allFreeSlots.add(free);
                    }
                }
            }
            cursorDay = cursorDay.plusDays(1);
        }

        // Multi-day operation (> 1 full shift): consume productive minutes across free shift segments
        if (!allFreeSlots.isEmpty()) {
            long remaining = durationMinutes;
            LocalDateTime firstStart = allFreeSlots.get(0).start();
            LocalDateTime lastEnd = firstStart.plusMinutes(durationMinutes);
            for (Interval seg : allFreeSlots) {
                long len = Duration.between(seg.start(), seg.end()).toMinutes();
                if (len <= 0) continue;
                if (remaining <= len) {
                    lastEnd = seg.start().plusMinutes(remaining);
                    remaining = 0;
                    break;
                }
                remaining -= len;
                lastEnd = seg.end();
            }
            return new Interval(firstStart, lastEnd, label);
        }

        return new Interval(earliestStart, earliestStart.plusMinutes(durationMinutes), label);
    }

    private Interval resolveDailyShift(WorkCenter wc, LocalDate day, List<Interval> shiftOverrides) {
        for (Interval ov : shiftOverrides) {
            if (!ov.start().toLocalDate().isAfter(day) && !ov.end().toLocalDate().isBefore(day)) {
                int sh = ov.start().getHour();
                int eh = ov.end().getHour() > sh ? ov.end().getHour() : 17;
                return new Interval(day.atTime(sh, 0), day.atTime(eh, 0), "SHIFT_OVERRIDE");
            }
        }
        if (day.getDayOfWeek() == DayOfWeek.SUNDAY) {
            return null;
        }
        int shifts = wc != null && wc.getShiftsPerDay() != null && wc.getShiftsPerDay() > 0 ? wc.getShiftsPerDay() : 1;
        double hrs = wc != null && wc.getHoursPerShift() != null && wc.getHoursPerShift().doubleValue() > 0
                ? wc.getHoursPerShift().doubleValue()
                : 8.0;
        long mins = Math.min(24L * 60L, Math.round(shifts * hrs * 60.0));
        LocalDateTime start = day.atTime(8, 0);
        LocalDateTime end = start.plusMinutes(mins);
        LocalDateTime dayCutoff = day.plusDays(1).atStartOfDay();
        if (end.isAfter(dayCutoff)) {
            start = day.atStartOfDay();
            end = start.plusMinutes(mins);
        }
        return new Interval(start, end, "SHIFT");
    }

    private List<Interval> subtractObstacles(LocalDateTime start, LocalDateTime end, List<Interval> obstacles) {
        List<Interval> result = new ArrayList<>();
        LocalDateTime cursor = start;
        for (Interval obs : obstacles) {
            if (!obs.end().isAfter(cursor)) continue;
            if (!obs.start().isBefore(end)) break;
            if (obs.start().isAfter(cursor)) {
                result.add(new Interval(cursor, obs.start(), "FREE"));
            }
            if (obs.end().isAfter(cursor)) {
                cursor = obs.end();
            }
            if (!cursor.isBefore(end)) {
                break;
            }
        }
        if (cursor.isBefore(end)) {
            result.add(new Interval(cursor, end, "FREE"));
        }
        return result;
    }

    private Map<String, List<Interval>> groupBlackoutsByWorkCenter(
            List<WorkCenter> workCenters, List<SchedulingBoardResponse.BlackoutBlock> blocks) {
        Map<String, List<Interval>> map = new HashMap<>();
        for (WorkCenter wc : workCenters) {
            map.put(normalizeCode(wc.getCode()), new ArrayList<>());
        }
        for (SchedulingBoardResponse.BlackoutBlock b : blocks) {
            Interval iv = new Interval(b.startAt(), b.endAt(), b.title());
            if (b.workCenterCode() == null) {
                for (List<Interval> list : map.values()) {
                    list.add(iv);
                }
            } else {
                map.computeIfAbsent(normalizeCode(b.workCenterCode()), k -> new ArrayList<>()).add(iv);
            }
        }
        return map;
    }

    private Map<String, List<Interval>> groupShiftOverrides(
            List<WorkCenter> workCenters, List<WorkCenterCalendar> entries) {
        Map<String, List<Interval>> map = new HashMap<>();
        for (WorkCenterCalendar c : entries) {
            if (c.getEntryType() != WorkCenterCalendarEntryType.SHIFT_OVERRIDE) continue;
            LocalDateTime st = c.getStartAt().toLocalDate().atTime(c.getWorkdayStartHour(), 0);
            LocalDateTime en = c.getEndAt().toLocalDate().atTime(c.getWorkdayEndHour(), 0);
            Interval iv = new Interval(st, en, c.getTitle());
            if (c.getWorkCenter() == null) {
                for (WorkCenter wc : workCenters) {
                    map.computeIfAbsent(normalizeCode(wc.getCode()), k -> new ArrayList<>()).add(iv);
                }
            } else {
                map.computeIfAbsent(normalizeCode(c.getWorkCenter().getCode()), k -> new ArrayList<>()).add(iv);
            }
        }
        return map;
    }

    private long computeDurationMinutes(ProductionOrderOperation op, WorkCenter wc) {
        if (op.getScheduledStartAt() != null && op.getScheduledEndAt() != null
                && op.getScheduledEndAt().isAfter(op.getScheduledStartAt())) {
            return Math.max(15L, Duration.between(op.getScheduledStartAt(), op.getScheduledEndAt()).toMinutes());
        }
        double std = op.getStandardMinutes() != null && op.getStandardMinutes().doubleValue() > 0
                ? op.getStandardMinutes().doubleValue()
                : 60.0;
        double qty = op.getProductionOrder().getProductionQuantity() != null
                && op.getProductionOrder().getProductionQuantity().doubleValue() > 0
                ? op.getProductionOrder().getProductionQuantity().doubleValue()
                : 1.0;
        double eff = wc != null && wc.getEfficiencyPercent() != null && wc.getEfficiencyPercent().doubleValue() > 0
                ? wc.getEfficiencyPercent().doubleValue()
                : 100.0;
        return Math.max(30L, Math.round(std * qty * 100.0 / eff));
    }

    private long countWorkingDays(LocalDate from, LocalDate to) {
        long count = 0;
        LocalDate d = from;
        while (!d.isAfter(to)) {
            if (d.getDayOfWeek() != DayOfWeek.SUNDAY) count++;
            d = d.plusDays(1);
        }
        return count;
    }

    private WorkCenter findWorkCenter(List<WorkCenter> workCenters, String code) {
        if (code == null || code.isBlank()) return null;
        String clean = code.trim();
        return workCenters.stream()
                .filter(w -> w.getCode().equalsIgnoreCase(clean))
                .findFirst()
                .orElse(null);
    }

    private static String normalizeCode(String raw) {
        return raw != null ? raw.trim().toUpperCase(Locale.ROOT) : "";
    }

    private static boolean overlaps(LocalDateTime aStart, LocalDateTime aEnd, LocalDateTime bStart, LocalDateTime bEnd) {
        return aStart.isBefore(bEnd) && aEnd.isAfter(bStart);
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }
}
