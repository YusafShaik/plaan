package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.RecordIpqcRequest;
import com.mandren.dto.response.InProcessInspectionResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.InProcessInspectionRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.ProductionOrderOperationRepository;
import com.mandren.repository.ProductionOrderRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class InProcessInspectionService {

    private static final String IPQC_PREFIX = "IPQC-";

    private final InProcessInspectionRepository ipqcRepository;
    private final OrganizationRepository organizationRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final ProductionOrderOperationRepository operationRepository;

    @Transactional(readOnly = true)
    public List<InProcessInspectionResponse> list(Long orgId, Long productionOrderId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        List<InProcessInspection> list = productionOrderId != null
                ? ipqcRepository.findByProductionOrderIdOrderByIdAsc(productionOrderId)
                        .stream().filter(i -> i.getOrganization().getId().equals(orgId)).toList()
                : ipqcRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId);
        return list.stream().map(this::map).toList();
    }

    @Transactional
    public InProcessInspectionResponse record(Long orgId, RecordIpqcRequest req, String inspectorName) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        ProductionOrder mo = productionOrderRepository.findByIdAndOrganizationId(req.productionOrderId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + req.productionOrderId()));
        ProductionOrderOperation op = operationRepository
                .findByIdAndProductionOrder_Organization_Id(req.operationId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Operation not found with id: " + req.operationId()));
        if (!op.getProductionOrder().getId().equals(mo.getId())) {
            throw new IllegalArgumentException("Operation does not belong to Production Order " + mo.getOrderNumber());
        }

        int nextNum = ipqcRepository.findMaxInspectionNumberByOrganizationId(orgId) + 1;
        InProcessInspection inspection = InProcessInspection.builder()
                .organization(org)
                .inspectionNumber(String.format("%s%03d", IPQC_PREFIX, nextNum))
                .productionOrder(mo)
                .operation(op)
                .item(mo.getProduct())
                .inspectionDate(req.inspectionDate() != null ? req.inspectionDate() : LocalDate.now())
                .sampleSize(nz(req.sampleSize(), BigDecimal.ONE))
                .inspectedQty(nz(req.inspectedQty(), BigDecimal.ZERO))
                .passedQty(nz(req.passedQty(), BigDecimal.ZERO))
                .failedQty(nz(req.failedQty(), BigDecimal.ZERO))
                .reworkQty(nz(req.reworkQty(), BigDecimal.ZERO))
                .checkpointParameters(trimOrNull(req.checkpointParameters()))
                .measuredValues(trimOrNull(req.measuredValues()))
                .disposition(req.disposition())
                .inspectorName(inspectorName != null ? inspectorName : "QC Inspector")
                .notes(trimOrNull(req.notes()))
                .build();

        InProcessInspection saved = ipqcRepository.save(inspection);
        log.info("Recorded IPQC {} on MO {} op #{} disposition={}",
                saved.getInspectionNumber(), mo.getOrderNumber(), op.getSequenceNo(), saved.getDisposition());
        return map(saved);
    }

    private InProcessInspectionResponse map(InProcessInspection i) {
        return new InProcessInspectionResponse(
                i.getId(),
                i.getInspectionNumber(),
                i.getProductionOrder().getId(),
                i.getProductionOrder().getOrderNumber(),
                i.getOperation().getId(),
                i.getOperation().getSequenceNo(),
                i.getOperation().getOperationName(),
                i.getItem().getId(),
                i.getItem().getItemCode(),
                i.getItem().getName(),
                i.getInspectionDate(),
                i.getSampleSize(),
                i.getInspectedQty(),
                i.getPassedQty(),
                i.getFailedQty(),
                i.getReworkQty(),
                i.getCheckpointParameters(),
                i.getMeasuredValues(),
                i.getDisposition(),
                i.getInspectorName(),
                i.getNotes(),
                i.getCreatedAt(),
                i.getUpdatedAt()
        );
    }

    private static BigDecimal nz(BigDecimal v, BigDecimal def) {
        return (v != null ? v : def).setScale(3, RoundingMode.HALF_UP);
    }

    private static String trimOrNull(String s) {
        if (s == null || s.isBlank()) return null;
        return s.trim();
    }
}
