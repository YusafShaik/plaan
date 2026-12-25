package com.mandren.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateWorkCenterRequest;
import com.mandren.dto.request.UpdateWorkCenterRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.WorkCenterLoadRowResponse;
import com.mandren.dto.response.WorkCenterResponse;
import com.mandren.entity.Equipment;
import com.mandren.entity.Organization;
import com.mandren.entity.ProductionOrderOperation;
import com.mandren.entity.ProductionOrderOperationStatus;
import com.mandren.entity.ProductionOrderStatus;
import com.mandren.entity.WorkCenter;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.EquipmentRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.ProductionOrderOperationRepository;
import com.mandren.repository.WorkCenterRepository;
import com.mandren.service.WorkCenterService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkCenterServiceImpl implements WorkCenterService {

    private static final String CODE_PREFIX = "WC-";

    private final WorkCenterRepository workCenterRepository;
    private final OrganizationRepository organizationRepository;
    private final EquipmentRepository equipmentRepository;
    private final ProductionOrderOperationRepository productionOrderOperationRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<WorkCenterResponse> getWorkCenters(
            Long orgId, String search, Boolean active, Pageable pageable) {
        requireOrg(orgId);
        Specification<WorkCenter> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("code")), pattern),
                        cb.like(cb.lower(root.get("name")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<WorkCenter> page = workCenterRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::map));
    }

    @Override
    @Transactional(readOnly = true)
    public List<WorkCenterResponse> listActive(Long orgId) {
        requireOrg(orgId);
        return workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId).stream()
                .map(this::map)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public WorkCenterResponse getById(Long orgId, Long id) {
        requireOrg(orgId);
        return map(find(orgId, id));
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextCode(Long orgId) {
        requireOrg(orgId);
        int max = workCenterRepository.findMaxWorkCenterNumberByOrganizationId(orgId);
        return String.format("%s%03d", CODE_PREFIX, max + 1);
    }

    @Override
    @Transactional
    public WorkCenterResponse create(Long orgId, CreateWorkCenterRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
        String name = request.name().trim();
        if (name.isEmpty()) {
            throw new IllegalArgumentException("Name is required");
        }
        String code = request.code() != null && !request.code().isBlank()
                ? request.code().trim().toUpperCase(Locale.ROOT)
                : getNextCode(orgId);
        if (workCenterRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, code)) {
            throw new IllegalArgumentException("Work center code already exists: " + code);
        }
        Equipment equipment = resolveEquipment(orgId, request.equipmentId());
        WorkCenter saved = workCenterRepository.save(WorkCenter.builder()
                .organization(org)
                .code(code)
                .name(name)
                .description(blankToNull(request.description()))
                .hourlyRate(nonNegativeRate(request.hourlyRate()))
                .overheadRatePerHour(nonNegativeRate(request.overheadRatePerHour()))
                .shiftsPerDay(normalizeShifts(request.shiftsPerDay()))
                .hoursPerShift(normalizeHoursPerShift(request.hoursPerShift()))
                .efficiencyPercent(normalizeEfficiency(request.efficiencyPercent()))
                .equipment(equipment)
                .active(true)
                .build());
        log.info("Created work center {} for org {}", saved.getCode(), orgId);
        return map(saved);
    }

    @Override
    @Transactional
    public WorkCenterResponse update(Long orgId, Long id, UpdateWorkCenterRequest request) {
        requireOrg(orgId);
        WorkCenter wc = find(orgId, id);
        wc.setName(request.name().trim());
        wc.setDescription(blankToNull(request.description()));
        wc.setHourlyRate(nonNegativeRate(request.hourlyRate()));
        wc.setOverheadRatePerHour(nonNegativeRate(request.overheadRatePerHour()));
        wc.setShiftsPerDay(normalizeShifts(request.shiftsPerDay()));
        wc.setHoursPerShift(normalizeHoursPerShift(request.hoursPerShift()));
        wc.setEfficiencyPercent(normalizeEfficiency(request.efficiencyPercent()));
        wc.setEquipment(resolveEquipment(orgId, request.equipmentId()));
        return map(workCenterRepository.save(wc));
    }

    @Override
    @Transactional(readOnly = true)
    public List<WorkCenterLoadRowResponse> getLoadReport(Long orgId, int days) {
        requireOrg(orgId);
        int windowDays = Math.max(1, days);
        List<WorkCenter> workCenters = workCenterRepository.findByOrganizationIdAndActiveTrueOrderByCodeAsc(orgId);
        List<ProductionOrderOperation> allOps = productionOrderOperationRepository.findByProductionOrder_Organization_Id(orgId);

        Map<String, List<ProductionOrderOperation>> opsByWc = new HashMap<>();
        for (ProductionOrderOperation op : allOps) {
            if (op.getWorkCenterCode() == null) continue;
            if (op.getProductionOrder().getStatus() == ProductionOrderStatus.CANCELLED) continue;
            opsByWc.computeIfAbsent(op.getWorkCenterCode().toUpperCase(Locale.ROOT), k -> new ArrayList<>()).add(op);
        }

        BigDecimal sixty = new BigDecimal("60");
        BigDecimal hundred = new BigDecimal("100");
        List<WorkCenterLoadRowResponse> rows = new ArrayList<>();

        for (WorkCenter wc : workCenters) {
            BigDecimal dailyCap = computeDailyCapacityHours(wc);
            BigDecimal periodCap = dailyCap.multiply(BigDecimal.valueOf(windowDays)).setScale(2, RoundingMode.HALF_UP);
            List<ProductionOrderOperation> wcOps = opsByWc.getOrDefault(wc.getCode().toUpperCase(Locale.ROOT), List.of());

            BigDecimal plannedMins = BigDecimal.ZERO;
            BigDecimal actualMins = BigDecimal.ZERO;
            BigDecimal scrapTotal = BigDecimal.ZERO;
            int openCount = 0;
            int completedCount = 0;

            for (ProductionOrderOperation op : wcOps) {
                if (op.getStatus() == ProductionOrderOperationStatus.COMPLETED) {
                    completedCount++;
                    BigDecimal logged = op.getActualMinutes() != null ? op.getActualMinutes() : nz(op.getStandardMinutes());
                    actualMins = actualMins.add(logged).add(nz(op.getSetupMinutes()));
                } else {
                    openCount++;
                }
                plannedMins = plannedMins.add(nz(op.getStandardMinutes()));
                scrapTotal = scrapTotal.add(nz(op.getScrapQty()));
            }

            BigDecimal plannedHours = plannedMins.divide(sixty, 2, RoundingMode.HALF_UP);
            BigDecimal actualHours = actualMins.divide(sixty, 2, RoundingMode.HALF_UP);
            BigDecimal utilization = periodCap.compareTo(BigDecimal.ZERO) > 0
                    ? plannedHours.multiply(hundred).divide(periodCap, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

            // Standard hours produced for completed ops vs actual hours spent
            BigDecimal completedStdMins = wcOps.stream()
                    .filter(o -> o.getStatus() == ProductionOrderOperationStatus.COMPLETED)
                    .map(o -> nz(o.getStandardMinutes()))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal measuredEfficiency = actualMins.compareTo(BigDecimal.ZERO) > 0
                    ? completedStdMins.multiply(hundred).divide(actualMins, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

            rows.add(new WorkCenterLoadRowResponse(
                    wc.getId(),
                    wc.getCode(),
                    wc.getName(),
                    wc.getEquipment() != null ? wc.getEquipment().getEquipmentCode() : null,
                    wc.getEquipment() != null ? wc.getEquipment().getEquipmentName() : null,
                    wc.getShiftsPerDay() != null ? wc.getShiftsPerDay() : 1,
                    wc.getHoursPerShift() != null ? wc.getHoursPerShift() : new BigDecimal("8.00"),
                    wc.getEfficiencyPercent() != null ? wc.getEfficiencyPercent() : hundred,
                    periodCap,
                    plannedHours,
                    actualHours,
                    utilization,
                    measuredEfficiency,
                    openCount,
                    completedCount,
                    scrapTotal.setScale(3, RoundingMode.HALF_UP)
            ));
        }
        return rows;
    }

    @Override
    @Transactional
    public WorkCenterResponse toggleStatus(Long orgId, Long id) {
        requireOrg(orgId);
        WorkCenter wc = find(orgId, id);
        wc.setActive(!wc.isActive());
        return map(workCenterRepository.save(wc));
    }

    private WorkCenter find(Long orgId, Long id) {
        return workCenterRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Work center not found with id: " + id));
    }

    private WorkCenterResponse map(WorkCenter wc) {
        int shifts = wc.getShiftsPerDay() != null ? wc.getShiftsPerDay() : 1;
        BigDecimal hoursPerShift = wc.getHoursPerShift() != null ? wc.getHoursPerShift() : new BigDecimal("8.00");
        BigDecimal eff = wc.getEfficiencyPercent() != null ? wc.getEfficiencyPercent() : new BigDecimal("100.00");
        return new WorkCenterResponse(
                wc.getId(),
                wc.getCode(),
                wc.getName(),
                wc.getDescription(),
                wc.getHourlyRate(),
                wc.getOverheadRatePerHour(),
                shifts,
                hoursPerShift,
                eff,
                computeDailyCapacityHours(wc),
                wc.getEquipment() != null ? wc.getEquipment().getId() : null,
                wc.getEquipment() != null ? wc.getEquipment().getEquipmentCode() : null,
                wc.getEquipment() != null ? wc.getEquipment().getEquipmentName() : null,
                wc.isActive(),
                wc.getCreatedAt()
        );
    }

    private Equipment resolveEquipment(Long orgId, Long equipmentId) {
        if (equipmentId == null) return null;
        return equipmentRepository.findByIdAndOrganizationId(equipmentId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Equipment not found with id: " + equipmentId));
    }

    private static BigDecimal computeDailyCapacityHours(WorkCenter wc) {
        int shifts = wc.getShiftsPerDay() != null ? wc.getShiftsPerDay() : 1;
        BigDecimal hps = wc.getHoursPerShift() != null ? wc.getHoursPerShift() : new BigDecimal("8.00");
        BigDecimal eff = wc.getEfficiencyPercent() != null ? wc.getEfficiencyPercent() : new BigDecimal("100.00");
        return BigDecimal.valueOf(shifts)
                .multiply(hps)
                .multiply(eff)
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
    }

    private static Integer normalizeShifts(Integer s) {
        if (s == null) return 1;
        if (s < 1 || s > 4) throw new IllegalArgumentException("Shifts per day must be between 1 and 4");
        return s;
    }

    private static BigDecimal normalizeHoursPerShift(BigDecimal h) {
        if (h == null) return new BigDecimal("8.00");
        if (h.compareTo(BigDecimal.ZERO) <= 0 || h.compareTo(new BigDecimal("24")) > 0) {
            throw new IllegalArgumentException("Hours per shift must be between 0 and 24");
        }
        return h.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal normalizeEfficiency(BigDecimal eff) {
        if (eff == null) return new BigDecimal("100.00");
        if (eff.compareTo(BigDecimal.ZERO) <= 0 || eff.compareTo(new BigDecimal("200")) > 0) {
            throw new IllegalArgumentException("Efficiency percent must be between 0 and 200");
        }
        return eff.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal nz(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private static BigDecimal nonNegativeRate(BigDecimal v) {
        if (v == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (v.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Hourly/overhead rate cannot be negative");
        }
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private static String blankToNull(String s) {
        if (s == null || s.isBlank()) return null;
        return s.trim();
    }
}
