package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateEcoRequest;
import com.mandren.dto.response.EcoResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.BomRepository;
import com.mandren.repository.EngineeringChangeOrderRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.OrganizationRepository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class EcoService {

    private static final String ECO_PREFIX = "ECO-";

    private final EngineeringChangeOrderRepository ecoRepository;
    private final OrganizationRepository organizationRepository;
    private final ItemRepository itemRepository;
    private final BomRepository bomRepository;
    private final BomService bomService;

    @Transactional(readOnly = true)
    public List<EcoResponse> listEcos(Long orgId, EcoStatus status) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        List<EngineeringChangeOrder> list = status != null
                ? ecoRepository.findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(orgId, status)
                : ecoRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId);
        return list.stream().map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public EcoResponse getEcoById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        return mapToResponse(findEco(orgId, id));
    }

    @Transactional
    public EcoResponse createEco(Long orgId, CreateEcoRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        Item item = itemRepository.findByIdAndOrganizationId(request.itemId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + request.itemId()));
        Bom toBom = bomRepository.findByIdAndOrganizationId(request.toBomId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Target BOM revision not found with id: " + request.toBomId()));

        if (!toBom.getProduct().getId().equals(item.getId())) {
            throw new IllegalArgumentException("Target BOM (" + toBom.getBomCode() + ") does not belong to item: " + item.getName());
        }
        if (toBom.getItems() == null || toBom.getItems().isEmpty()) {
            throw new IllegalArgumentException("Target BOM (" + toBom.getBomCode() + ") must have at least one component.");
        }

        Bom fromBom = null;
        if (request.fromBomId() != null) {
            fromBom = bomRepository.findByIdAndOrganizationId(request.fromBomId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Source BOM revision not found with id: " + request.fromBomId()));
            if (!fromBom.getProduct().getId().equals(item.getId())) {
                throw new IllegalArgumentException("Source BOM (" + fromBom.getBomCode() + ") does not belong to item: " + item.getName());
            }
        } else {
            fromBom = bomService.resolveEffectiveBomEntity(orgId, item.getId(), LocalDate.now());
            if (fromBom != null && fromBom.getId().equals(toBom.getId())) {
                fromBom = null;
            }
        }

        if (fromBom != null && fromBom.getId().equals(toBom.getId())) {
            throw new IllegalArgumentException("From BOM and To BOM cannot be the same revision.");
        }

        int nextNum = ecoRepository.findMaxEcoNumberByOrganizationId(orgId) + 1;
        EngineeringChangeOrder eco = EngineeringChangeOrder.builder()
                .organization(org)
                .ecoNumber(String.format("%s%03d", ECO_PREFIX, nextNum))
                .item(item)
                .fromBom(fromBom)
                .toBom(toBom)
                .reason(request.reason().trim())
                .changeSummary(trimOrNull(request.changeSummary()))
                .impactNotes(trimOrNull(request.impactNotes()))
                .status(EcoStatus.DRAFT)
                .effectiveDate(request.effectiveDate())
                .build();

        EngineeringChangeOrder saved = ecoRepository.save(eco);
        log.info("Created ECO {} for item {} (to BOM {}) in org {}", saved.getEcoNumber(), item.getItemCode(), toBom.getBomCode(), orgId);
        return mapToResponse(saved);
    }

    @Transactional
    public EcoResponse submitForReview(Long orgId, Long id) {
        EngineeringChangeOrder eco = findEco(orgId, id);
        if (eco.getStatus() != EcoStatus.DRAFT) {
            throw new IllegalStateException("Only DRAFT ECOs can be submitted for review.");
        }
        eco.setStatus(EcoStatus.IN_REVIEW);
        return mapToResponse(ecoRepository.save(eco));
    }

    @Transactional
    public EcoResponse approveEco(Long orgId, Long id, String approver) {
        EngineeringChangeOrder eco = findEco(orgId, id);
        if (eco.getStatus() != EcoStatus.DRAFT && eco.getStatus() != EcoStatus.IN_REVIEW) {
            throw new IllegalStateException("Only DRAFT or IN_REVIEW ECOs can be approved.");
        }
        eco.setStatus(EcoStatus.APPROVED);
        eco.setApprovedBy(approver != null ? approver : "System");
        eco.setApprovedAt(LocalDateTime.now());
        eco.setRejectedReason(null);
        return mapToResponse(ecoRepository.save(eco));
    }

    @Transactional
    public EcoResponse rejectEco(Long orgId, Long id, String reason) {
        EngineeringChangeOrder eco = findEco(orgId, id);
        if (eco.getStatus() == EcoStatus.IMPLEMENTED || eco.getStatus() == EcoStatus.REJECTED) {
            throw new IllegalStateException("ECO in status " + eco.getStatus() + " cannot be rejected.");
        }
        eco.setStatus(EcoStatus.REJECTED);
        eco.setRejectedReason(trimOrNull(reason));
        return mapToResponse(ecoRepository.save(eco));
    }

    @Transactional
    public EcoResponse implementEco(Long orgId, Long id, LocalDate effectiveDateOverride, String actor) {
        EngineeringChangeOrder eco = findEco(orgId, id);
        if (eco.getStatus() != EcoStatus.APPROVED) {
            throw new IllegalStateException("ECO must be APPROVED before it can be implemented.");
        }

        Bom toBom = eco.getToBom();
        if (toBom.getItems() == null || toBom.getItems().isEmpty()) {
            throw new IllegalArgumentException("Target BOM has no components to promote.");
        }

        // Acyclicity validation (YUS-11) on promoted BOM revision
        bomService.validateAcyclicGraphForPromotion(orgId, toBom);

        LocalDate today = LocalDate.now();
        LocalDate effDate = effectiveDateOverride != null
                ? effectiveDateOverride
                : (eco.getEffectiveDate() != null ? eco.getEffectiveDate() : today);
        LocalDate prevEnd = effDate.minusDays(1);

        Bom fromBom = eco.getFromBom();
        if (fromBom != null) {
            fromBom.setEffectiveTo(prevEnd);
            boolean immediateCutover = !effDate.isAfter(today)
                    || (fromBom.getEffectiveFrom() != null && prevEnd.isBefore(fromBom.getEffectiveFrom()));
            if (immediateCutover) {
                fromBom.setStatus(BomStatus.INACTIVE);
                fromBom.setDefaultBom(false);
            } else {
                fromBom.setDefaultBom(true);
            }
            bomRepository.save(fromBom);
        }

        // Also close/verify any other ACTIVE BOM on the same product so date windows never overlap
        List<Bom> otherActives = bomRepository
                .findByOrganizationIdAndProductIdAndStatusOrderByDefaultBomDescEffectiveFromDescIdDesc(
                        orgId, eco.getItem().getId(), BomStatus.ACTIVE);
        for (Bom active : otherActives) {
            if (active.getId().equals(toBom.getId())) continue;
            if (fromBom != null && active.getId().equals(fromBom.getId())) continue;
            if (bomService.datesOverlap(effDate, null, active.getEffectiveFrom(), active.getEffectiveTo())) {
                if (!effDate.isAfter(today)) {
                    active.setEffectiveTo(prevEnd);
                    active.setStatus(BomStatus.INACTIVE);
                    active.setDefaultBom(false);
                    bomRepository.save(active);
                } else {
                    throw new IllegalStateException("Active BOM " + active.getBomCode()
                            + " (" + active.getRevision() + ") overlaps with effective date " + effDate);
                }
            }
        }

        toBom.setStatus(BomStatus.ACTIVE);
        toBom.setEffectiveFrom(effDate);
        toBom.setEffectiveTo(null);
        toBom.setDefaultBom(!effDate.isAfter(today) || fromBom == null || fromBom.getStatus() == BomStatus.INACTIVE);
        bomRepository.save(toBom);

        eco.setStatus(EcoStatus.IMPLEMENTED);
        eco.setEffectiveDate(effDate);
        eco.setImplementedBy(actor != null ? actor : "System");
        eco.setImplementedAt(LocalDateTime.now());
        EngineeringChangeOrder saved = ecoRepository.save(eco);
        log.info("Implemented ECO {}: promoted {} ({}) effective {} in org {}",
                saved.getEcoNumber(), toBom.getBomCode(), toBom.getRevision(), effDate, orgId);
        return mapToResponse(saved);
    }

    private EngineeringChangeOrder findEco(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        return ecoRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("ECO not found with id: " + id));
    }

    private EcoResponse mapToResponse(EngineeringChangeOrder eco) {
        Bom from = eco.getFromBom();
        Bom to = eco.getToBom();
        return new EcoResponse(
                eco.getId(),
                eco.getEcoNumber(),
                eco.getItem().getId(),
                eco.getItem().getItemCode(),
                eco.getItem().getName(),
                from != null ? from.getId() : null,
                from != null ? from.getBomCode() : null,
                from != null ? from.getRevision() : null,
                to.getId(),
                to.getBomCode(),
                to.getRevision(),
                eco.getReason(),
                eco.getChangeSummary(),
                eco.getImpactNotes(),
                eco.getStatus(),
                eco.getEffectiveDate(),
                eco.getApprovedBy(),
                eco.getApprovedAt(),
                eco.getImplementedBy(),
                eco.getImplementedAt(),
                eco.getRejectedReason(),
                eco.getCreatedAt(),
                eco.getUpdatedAt()
        );
    }

    private static String trimOrNull(String val) {
        if (val == null) return null;
        String trimmed = val.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
