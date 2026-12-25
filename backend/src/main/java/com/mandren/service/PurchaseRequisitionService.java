package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreatePurchaseRequisitionRequest;
import com.mandren.dto.response.PurchaseRequisitionResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.ApprovalRequestRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.PurchaseRequisitionRepository;
import com.mandren.repository.SupplierRfqRepository;
import com.mandren.repository.WarehouseRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class PurchaseRequisitionService {

    private static final String PR_PREFIX = "PR-";

    private final PurchaseRequisitionRepository requisitionRepository;
    private final OrganizationRepository organizationRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final ApprovalSubmissionService approvalSubmissionService;
    private final InventoryValuationService inventoryValuationService;
    private final SupplierRfqRepository rfqRepository;
    private final ApprovalRequestRepository approvalRequestRepository;

    @Transactional(readOnly = true)
    public List<PurchaseRequisitionResponse> list(Long orgId, PurchaseRequisitionStatus status) {
        requireOrg(orgId);
        List<PurchaseRequisition> rows = status != null
                ? requisitionRepository.findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(orgId, status)
                : requisitionRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId);
        return rows.stream().map(this::map).toList();
    }

    @Transactional(readOnly = true)
    public PurchaseRequisitionResponse getById(Long orgId, Long id) {
        requireOrg(orgId);
        return map(find(orgId, id));
    }

    @Transactional
    public PurchaseRequisitionResponse create(
            Long orgId, CreatePurchaseRequisitionRequest request, String requestedBy) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        Warehouse wh = warehouseRepository.findByIdAndOrganizationId(request.receivingWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.receivingWarehouseId()));

        int nextNum = requisitionRepository.findMaxPrNumberByOrganizationId(orgId) + 1;
        PurchaseRequisition pr = PurchaseRequisition.builder()
                .organization(org)
                .prNumber(String.format("%s%03d", PR_PREFIX, nextNum))
                .requestedBy(requestedBy != null && !requestedBy.isBlank() ? requestedBy : "System")
                .department(trimOrNull(request.department()))
                .requiredByDate(request.requiredByDate())
                .receivingWarehouse(wh)
                .notes(trimOrNull(request.notes()))
                .status(PurchaseRequisitionStatus.DRAFT)
                .approvalState(ApprovalState.NOT_REQUIRED)
                .build();

        applyItems(orgId, pr, wh, request.items());

        PurchaseRequisition saved = requisitionRepository.save(pr);
        log.info("Created PR {} for org {}", saved.getPrNumber(), orgId);
        return map(saved);
    }

    @Transactional
    public PurchaseRequisitionResponse update(Long orgId, Long id, CreatePurchaseRequisitionRequest request) {
        requireOrg(orgId);
        PurchaseRequisition pr = find(orgId, id);
        if (pr.getStatus() != PurchaseRequisitionStatus.DRAFT && pr.getStatus() != PurchaseRequisitionStatus.REJECTED) {
            throw new IllegalStateException("Only DRAFT or REJECTED requisitions can be edited.");
        }
        Warehouse wh = warehouseRepository.findByIdAndOrganizationId(request.receivingWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + request.receivingWarehouseId()));

        pr.setDepartment(trimOrNull(request.department()));
        pr.setRequiredByDate(request.requiredByDate());
        pr.setReceivingWarehouse(wh);
        pr.setNotes(trimOrNull(request.notes()));
        pr.getItems().clear();
        requisitionRepository.saveAndFlush(pr);
        applyItems(orgId, pr, wh, request.items());

        PurchaseRequisition saved = requisitionRepository.save(pr);
        log.info("Updated PR {} for org {}", saved.getPrNumber(), orgId);
        return map(saved);
    }

    private void applyItems(
            Long orgId,
            PurchaseRequisition pr,
            Warehouse wh,
            List<CreatePurchaseRequisitionRequest.PurchaseRequisitionItemRequest> lines) {
        BigDecimal estTotal = BigDecimal.ZERO;
        for (CreatePurchaseRequisitionRequest.PurchaseRequisitionItemRequest line : lines) {
            Item item = itemRepository.findByIdAndOrganizationId(line.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + line.itemId()));
            BigDecimal price = line.estimatedUnitPrice() != null
                    ? line.estimatedUnitPrice().setScale(2, RoundingMode.HALF_UP)
                    : inventoryValuationService.getCurrentWeightedUnitCost(orgId, item.getId(), wh.getId())
                            .setScale(2, RoundingMode.HALF_UP);
            BigDecimal qty = line.quantity().setScale(3, RoundingMode.HALF_UP);
            estTotal = estTotal.add(qty.multiply(price));

            pr.addItem(PurchaseRequisitionItem.builder()
                    .item(item)
                    .quantity(qty)
                    .estimatedUnitPrice(price)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .notes(trimOrNull(line.notes()))
                    .build());
        }
        pr.setEstimatedTotal(estTotal.setScale(2, RoundingMode.HALF_UP));
    }

    @Transactional
    public PurchaseRequisitionResponse submitForApproval(Long orgId, Long id) {
        requireOrg(orgId);
        PurchaseRequisition pr = find(orgId, id);
        if (pr.getStatus() != PurchaseRequisitionStatus.DRAFT && pr.getStatus() != PurchaseRequisitionStatus.REJECTED) {
            throw new IllegalStateException("Only DRAFT or REJECTED requisitions can be submitted.");
        }

        String summary = String.format("Purchase Requisition %s (%d items)", pr.getPrNumber(), pr.getItems().size());
        Optional<ApprovalRequest> submitted = approvalSubmissionService.submitIfRequired(
                orgId,
                ApprovalEntityType.PURCHASE_REQUISITION,
                pr.getId(),
                pr.getPrNumber(),
                summary,
                pr.getEstimatedTotal(),
                Map.of());

        if (submitted.isPresent()) {
            pr.setStatus(PurchaseRequisitionStatus.PENDING_APPROVAL);
            pr.setApprovalState(ApprovalState.PENDING_APPROVAL);
        } else {
            pr.setStatus(PurchaseRequisitionStatus.APPROVED);
            pr.setApprovalState(ApprovalState.APPROVED);
        }
        return map(requisitionRepository.save(pr));
    }

    @Transactional
    public PurchaseRequisitionResponse rejectDirect(Long orgId, Long id) {
        requireOrg(orgId);
        PurchaseRequisition pr = find(orgId, id);
        if (pr.getStatus() == PurchaseRequisitionStatus.ORDERED) {
            throw new IllegalStateException("Ordered requisition cannot be rejected.");
        }
        pr.setStatus(PurchaseRequisitionStatus.REJECTED);
        pr.setApprovalState(ApprovalState.REJECTED);
        return map(requisitionRepository.save(pr));
    }

    @Transactional
    public PurchaseRequisitionResponse cancel(Long orgId, Long id) {
        requireOrg(orgId);
        PurchaseRequisition pr = find(orgId, id);
        if (pr.getStatus() == PurchaseRequisitionStatus.ORDERED) {
            throw new IllegalStateException("Ordered requisition cannot be cancelled; cancel the Purchase Order instead.");
        }
        if (pr.getStatus() == PurchaseRequisitionStatus.CANCELLED) {
            return map(pr);
        }

        // Close any open/quoting RFQs linked to this PR so nothing remains active.
        for (SupplierRfq rfq : rfqRepository.findByOrganizationIdAndRequisitionId(orgId, pr.getId())) {
            if (rfq.getStatus() == SupplierRfqStatus.OPEN || rfq.getStatus() == SupplierRfqStatus.QUOTING) {
                rfq.setStatus(SupplierRfqStatus.CLOSED);
                rfqRepository.save(rfq);
            }
        }

        // Cancel any pending approval request so it clears from the Approvals inbox.
        for (ApprovalRequest req : approvalRequestRepository
                .findByOrganizationIdAndEntityTypeAndEntityIdAndStatus(
                        orgId, ApprovalEntityType.PURCHASE_REQUISITION, pr.getId(), ApprovalRequestStatus.PENDING)) {
            req.setStatus(ApprovalRequestStatus.CANCELLED);
            req.setResolvedAt(LocalDateTime.now());
            approvalRequestRepository.save(req);
        }

        pr.setStatus(PurchaseRequisitionStatus.CANCELLED);
        if (pr.getApprovalState() == ApprovalState.PENDING_APPROVAL) {
            pr.setApprovalState(ApprovalState.NOT_REQUIRED);
        }
        log.info("Cancelled PR {} for org {}", pr.getPrNumber(), orgId);
        return map(requisitionRepository.save(pr));
    }

    private PurchaseRequisition find(Long orgId, Long id) {
        return requisitionRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase requisition not found with id: " + id));
    }

    private PurchaseRequisitionResponse map(PurchaseRequisition pr) {
        List<PurchaseRequisitionResponse.ItemLine> lines = pr.getItems().stream()
                .map(li -> new PurchaseRequisitionResponse.ItemLine(
                        li.getId(),
                        li.getItem().getId(),
                        li.getItem().getItemCode(),
                        li.getItem().getName(),
                        li.getItem().getHsnCode(),
                        li.getQuantity(),
                        li.getEstimatedUnitPrice(),
                        li.getUnitOfMeasure(),
                        li.getNotes()
                ))
                .toList();
        return new PurchaseRequisitionResponse(
                pr.getId(),
                pr.getPrNumber(),
                pr.getRequestedBy(),
                pr.getDepartment(),
                pr.getRequiredByDate(),
                pr.getReceivingWarehouse().getId(),
                pr.getReceivingWarehouse().getWarehouseCode(),
                pr.getReceivingWarehouse().getName(),
                pr.getNotes(),
                pr.getStatus(),
                pr.getApprovalState(),
                pr.getEstimatedTotal(),
                lines,
                pr.getCreatedAt(),
                pr.getUpdatedAt()
        );
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private static String trimOrNull(String val) {
        if (val == null || val.isBlank()) return null;
        return val.trim();
    }
}
