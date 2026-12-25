package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateNcrRequest;
import com.mandren.dto.request.UpdateNcrCapaRequest;
import com.mandren.dto.response.NonConformanceReportResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class NcrService {

    private static final String NCR_PREFIX = "NCR-";

    private final NonConformanceReportRepository ncrRepository;
    private final OrganizationRepository organizationRepository;
    private final ItemRepository itemRepository;
    private final UserRepository userRepository;
    private final InProcessInspectionRepository ipqcRepository;

    @Transactional(readOnly = true)
    public List<NonConformanceReportResponse> list(Long orgId, NcrStatus status, NcrSourceType sourceType) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        List<NonConformanceReport> list = status != null
                ? ncrRepository.findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(orgId, status)
                : (sourceType != null
                        ? ncrRepository.findByOrganizationIdAndSourceTypeOrderByCreatedAtDescIdDesc(orgId, sourceType)
                        : ncrRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId));
        return list.stream().map(this::map).toList();
    }

    @Transactional(readOnly = true)
    public NonConformanceReportResponse getById(Long orgId, Long id) {
        return map(find(orgId, id));
    }

    @Transactional
    public NonConformanceReportResponse create(Long orgId, CreateNcrRequest req) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
        Item item = itemRepository.findByIdAndOrganizationId(req.itemId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + req.itemId()));

        String ownerName = trimOrNull(req.ownerName());
        Long ownerId = req.ownerId();
        if (ownerId != null) {
            User owner = userRepository.findByIdAndOrganizationId(ownerId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Owner user not found with id: " + ownerId));
            ownerName = owner.getFullName() != null && !owner.getFullName().isBlank()
                    ? owner.getFullName() : owner.getEmail();
        }

        // If spawned from an IPQC inspection, mark that IPQC disposition as NCR_RAISED so gating knows it was dispositioned
        if (req.sourceType() == NcrSourceType.IPQC && req.sourceId() != null) {
            ipqcRepository.findByIdAndOrganizationId(req.sourceId(), orgId).ifPresent(ipqc -> {
                ipqc.setDisposition(IpqcDisposition.NCR_RAISED);
                ipqcRepository.save(ipqc);
            });
        }

        int nextNum = ncrRepository.findMaxNcrNumberByOrganizationId(orgId) + 1;
        NonConformanceReport ncr = NonConformanceReport.builder()
                .organization(org)
                .ncrNumber(String.format("%s%03d", NCR_PREFIX, nextNum))
                .sourceType(req.sourceType())
                .sourceId(req.sourceId())
                .sourceRefNumber(trimOrNull(req.sourceRefNumber()))
                .item(item)
                .lotNumber(trimOrNull(req.lotNumber()))
                .defectQty(req.defectQty() != null ? req.defectQty().setScale(3, RoundingMode.HALF_UP) : BigDecimal.ZERO)
                .severity(req.severity() != null ? req.severity() : NcrSeverity.MAJOR)
                .defectDescription(trimOrNull(req.defectDescription()))
                .ownerId(ownerId)
                .ownerName(ownerName)
                .status(NcrStatus.OPEN)
                .build();

        NonConformanceReport saved = ncrRepository.save(ncr);
        log.info("Created NCR {} source={} item={} org={}", saved.getNcrNumber(), saved.getSourceType(), item.getItemCode(), orgId);
        return map(saved);
    }

    @Transactional
    public NonConformanceReportResponse updateCapa(Long orgId, Long id, UpdateNcrCapaRequest req) {
        NonConformanceReport ncr = find(orgId, id);
        if (ncr.getStatus() == NcrStatus.CLOSED) {
            throw new IllegalStateException("Closed NCR " + ncr.getNcrNumber() + " cannot be modified.");
        }
        if (req.rootCause() != null) ncr.setRootCause(trimOrNull(req.rootCause()));
        if (req.correctiveAction() != null) ncr.setCorrectiveAction(trimOrNull(req.correctiveAction()));
        if (req.preventiveAction() != null) ncr.setPreventiveAction(trimOrNull(req.preventiveAction()));
        if (req.ownerId() != null) {
            User u = userRepository.findByIdAndOrganizationId(req.ownerId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("User not found"));
            ncr.setOwnerId(u.getId());
            ncr.setOwnerName(u.getFullName() != null ? u.getFullName() : u.getEmail());
        } else if (req.ownerName() != null) {
            ncr.setOwnerName(trimOrNull(req.ownerName()));
        }

        if (req.status() != null && req.status() != NcrStatus.CLOSED) {
            ncr.setStatus(req.status());
        } else if (ncr.getStatus() == NcrStatus.OPEN && (ncr.getRootCause() != null || ncr.getCorrectiveAction() != null)) {
            ncr.setStatus(ncr.getCorrectiveAction() != null ? NcrStatus.CAPA_IMPLEMENTED : NcrStatus.IN_ANALYSIS);
        }
        return map(ncrRepository.save(ncr));
    }

    @Transactional
    public NonConformanceReportResponse close(Long orgId, Long id, String closedBy) {
        NonConformanceReport ncr = find(orgId, id);
        if (ncr.getStatus() == NcrStatus.CLOSED) {
            return map(ncr);
        }
        if (ncr.getRootCause() == null || ncr.getRootCause().isBlank()
                || ncr.getCorrectiveAction() == null || ncr.getCorrectiveAction().isBlank()) {
            throw new IllegalStateException("Root cause and corrective action must be documented before closing NCR.");
        }
        ncr.setStatus(NcrStatus.CLOSED);
        ncr.setClosedAt(LocalDateTime.now());
        ncr.setClosedBy(closedBy != null ? closedBy : "Quality Manager");
        return map(ncrRepository.save(ncr));
    }

    private NonConformanceReport find(Long orgId, Long id) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        return ncrRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("NCR not found with id: " + id));
    }

    private NonConformanceReportResponse map(NonConformanceReport n) {
        return new NonConformanceReportResponse(
                n.getId(),
                n.getNcrNumber(),
                n.getSourceType(),
                n.getSourceId(),
                n.getSourceRefNumber(),
                n.getItem().getId(),
                n.getItem().getItemCode(),
                n.getItem().getName(),
                n.getLotNumber(),
                n.getDefectQty(),
                n.getSeverity(),
                n.getDefectDescription(),
                n.getRootCause(),
                n.getCorrectiveAction(),
                n.getPreventiveAction(),
                n.getOwnerId(),
                n.getOwnerName(),
                n.getStatus(),
                n.getClosedAt(),
                n.getClosedBy(),
                n.getCreatedAt(),
                n.getUpdatedAt()
        );
    }

    private static String trimOrNull(String s) {
        if (s == null || s.isBlank()) return null;
        return s.trim();
    }
}
