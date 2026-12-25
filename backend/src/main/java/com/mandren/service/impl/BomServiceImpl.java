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
import com.mandren.dto.request.BomItemRequest;
import com.mandren.dto.request.CloneBomRevisionRequest;
import com.mandren.dto.request.CreateBomRequest;
import com.mandren.dto.request.UpdateBomRequest;
import com.mandren.dto.response.BomDiffResponse;
import com.mandren.dto.response.BomItemResponse;
import com.mandren.dto.response.BomResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.Bom;
import com.mandren.entity.BomItem;
import com.mandren.entity.BomStatus;
import com.mandren.entity.Item;
import com.mandren.entity.Organization;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.BomRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.BomService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class BomServiceImpl implements BomService {

    private static final String BOM_PREFIX = "BOM-";

    private final BomRepository bomRepository;
    private final ItemRepository itemRepository;
    private final OrganizationRepository organizationRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<BomResponse> getBoms(
            Long orgId,
            String search,
            BomStatus status,
            Pageable pageable
    ) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<Bom> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.trim().isEmpty()) {
                String searchPattern = "%" + search.trim().toLowerCase() + "%";
                Predicate codeMatch = cb.like(cb.lower(root.get("bomCode")), searchPattern);
                Predicate productCodeMatch = cb.like(cb.lower(root.get("product").get("itemCode")), searchPattern);
                Predicate productNameMatch = cb.like(cb.lower(root.get("product").get("name")), searchPattern);
                predicates.add(cb.or(codeMatch, productCodeMatch, productNameMatch));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Bom> page = bomRepository.findAll(spec, pageable);
        List<BomResponse> content = page.getContent().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());

        return new PageResponse<>(
                content,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isFirst(),
                page.isLast()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public BomResponse getBomById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Bom bom = bomRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + id));
        return mapToResponse(bom);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextBomCode(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = bomRepository.findMaxBomNumberByOrganizationId(orgId);
        return String.format("%s%03d", BOM_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional
    public BomResponse createBom(Long orgId, CreateBomRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        Item product = itemRepository.findByIdAndOrganizationId(request.getProductId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + request.getProductId()));

        if (!product.isActive()) {
            throw new IllegalArgumentException("Cannot create BOM for inactive product: " + product.getName());
        }

        BigDecimal outputQty = request.getOutputQuantity() != null ? request.getOutputQuantity() : BigDecimal.ONE;
        if (outputQty.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Output quantity must be greater than zero.");
        }

        String bomCode = request.getBomCode();
        if (bomCode == null || bomCode.trim().isEmpty() || bomCode.startsWith("BOM-...")) {
            bomCode = getNextBomCode(orgId);
        } else {
            bomCode = bomCode.trim();
            if (bomRepository.existsByOrganizationIdAndBomCode(orgId, bomCode)) {
                throw new IllegalArgumentException("BOM code already exists: " + bomCode);
            }
        }

        BomStatus targetStatus = request.isSaveAndActivate() ? BomStatus.ACTIVE : BomStatus.DRAFT;

        if (request.getEffectiveFrom() != null && request.getEffectiveTo() != null
                && request.getEffectiveTo().isBefore(request.getEffectiveFrom())) {
            throw new IllegalArgumentException("Effective end date cannot precede effective start date.");
        }

        if (targetStatus == BomStatus.ACTIVE) {
            if (request.getItems() == null || request.getItems().isEmpty()) {
                throw new IllegalArgumentException("At least one component material is required to activate a BOM.");
            }
            assertNoOverlappingActiveBom(orgId, product.getId(), null, request.getEffectiveFrom(), request.getEffectiveTo(), product.getName());
        }

        String revision = normalizeRevision(request.getRevision());
        Bom bom = Bom.builder()
                .organization(org)
                .bomCode(bomCode)
                .revision(revision)
                .effectiveFrom(request.getEffectiveFrom())
                .effectiveTo(request.getEffectiveTo())
                .defaultBom(targetStatus == BomStatus.ACTIVE)
                .product(product)
                .outputQuantity(outputQty)
                .expectedYieldPercent(normalizeYield(request.getExpectedYieldPercent()))
                .phantom(request.isPhantom())
                .unitOfMeasure(product.getUnitOfMeasure())
                .status(targetStatus)
                .notes(request.getNotes() != null ? request.getNotes().trim() : null)
                .items(new ArrayList<>())
                .build();

        validateAndAttachComponents(orgId, product, request.getItems(), bom);
        if (targetStatus == BomStatus.ACTIVE) {
            validateAcyclicGraph(orgId, bom);
        }

        Bom saved = bomRepository.save(bom);
        log.info("Created BOM {} with status {} for org {}", saved.getBomCode(), saved.getStatus(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public BomResponse updateBom(Long orgId, Long id, UpdateBomRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Bom bom = bomRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + id));

        if (bom.getStatus() == BomStatus.INACTIVE) {
            throw new IllegalStateException("Inactive BOM cannot be edited. Please create a new draft BOM instead.");
        }

        if (bom.getStatus() == BomStatus.ACTIVE && !request.isSaveAndActivate()) {
            throw new IllegalStateException("Active BOM cannot be directly modified. Please deactivate it first or create a new draft BOM.");
        }

        Item product = itemRepository.findByIdAndOrganizationId(request.getProductId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + request.getProductId()));

        if (!product.isActive()) {
            throw new IllegalArgumentException("Cannot update BOM with inactive product: " + product.getName());
        }

        BigDecimal outputQty = request.getOutputQuantity() != null ? request.getOutputQuantity() : BigDecimal.ONE;
        if (outputQty.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Output quantity must be greater than zero.");
        }

        BomStatus targetStatus = request.isSaveAndActivate() ? BomStatus.ACTIVE : bom.getStatus();

        LocalDate effFrom = request.getEffectiveFrom() != null ? request.getEffectiveFrom() : bom.getEffectiveFrom();
        LocalDate effTo = request.getEffectiveTo() != null ? request.getEffectiveTo() : bom.getEffectiveTo();
        if (effFrom != null && effTo != null && effTo.isBefore(effFrom)) {
            throw new IllegalArgumentException("Effective end date cannot precede effective start date.");
        }

        if (targetStatus == BomStatus.ACTIVE) {
            if (request.getItems() == null || request.getItems().isEmpty()) {
                throw new IllegalArgumentException("At least one component material is required to activate a BOM.");
            }
            assertNoOverlappingActiveBom(orgId, product.getId(), id, effFrom, effTo, product.getName());
        }

        if (request.getRevision() != null && !request.getRevision().trim().isEmpty()) {
            bom.setRevision(request.getRevision().trim());
        }
        bom.setEffectiveFrom(request.getEffectiveFrom());
        bom.setEffectiveTo(request.getEffectiveTo());
        if (targetStatus == BomStatus.ACTIVE) {
            bom.setDefaultBom(true);
        }
        bom.setProduct(product);
        bom.setOutputQuantity(outputQty);
        bom.setExpectedYieldPercent(normalizeYield(request.getExpectedYieldPercent()));
        bom.setPhantom(request.isPhantom());
        bom.setUnitOfMeasure(product.getUnitOfMeasure());
        bom.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);
        bom.setStatus(targetStatus);

        bom.getItems().clear();
        validateAndAttachComponents(orgId, product, request.getItems(), bom);
        if (targetStatus == BomStatus.ACTIVE) {
            validateAcyclicGraph(orgId, bom);
        }

        Bom updated = bomRepository.save(bom);
        log.info("Updated BOM {} for org {}", updated.getBomCode(), orgId);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public BomResponse activateBom(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Bom bom = bomRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + id));

        if (bom.getStatus() == BomStatus.ACTIVE) {
            return mapToResponse(bom);
        }

        if (bom.getItems().isEmpty()) {
            throw new IllegalArgumentException("At least one component material is required to activate a BOM.");
        }

        assertNoOverlappingActiveBom(
                orgId, bom.getProduct().getId(), id, bom.getEffectiveFrom(), bom.getEffectiveTo(), bom.getProduct().getName());

        validateAcyclicGraph(orgId, bom);

        bom.setStatus(BomStatus.ACTIVE);
        if (bom.getParentBom() == null) {
            bom.setDefaultBom(true);
        }
        Bom saved = bomRepository.save(bom);
        log.info("Activated BOM {} for org {}", saved.getBomCode(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public BomResponse deactivateBom(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Bom bom = bomRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + id));

        if (bom.getStatus() != BomStatus.ACTIVE) {
            throw new IllegalStateException("Only active BOMs can be deactivated.");
        }

        bom.setStatus(BomStatus.INACTIVE);
        bom.setDefaultBom(false);
        Bom saved = bomRepository.save(bom);
        log.info("Deactivated BOM {} for org {}", saved.getBomCode(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deleteDraftBom(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Bom bom = bomRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + id));

        if (bom.getStatus() != BomStatus.DRAFT) {
            throw new IllegalStateException("Only draft BOMs can be deleted. Active or inactive BOMs must be preserved for audit history.");
        }

        bomRepository.delete(bom);
        log.info("Deleted draft BOM {} for org {}", bom.getBomCode(), orgId);
    }

    @Override
    @Transactional(readOnly = true)
    public BomResponse getActiveBomForProduct(Long orgId, Long productId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Bom bom = resolveEffectiveBomEntity(orgId, productId, LocalDate.now());
        return bom != null ? mapToResponse(bom) : null;
    }

    @Override
    @Transactional(readOnly = true)
    public List<BomResponse> getRevisionsForProduct(Long orgId, Long productId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        return bomRepository.findByOrganizationIdAndProductIdOrderByCreatedAtDescIdDesc(orgId, productId)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public BomResponse cloneRevision(Long orgId, Long sourceBomId, CloneBomRevisionRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Bom source = bomRepository.findByIdAndOrganizationId(sourceBomId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + sourceBomId));

        String nextRevision = (request != null && request.revision() != null && !request.revision().isBlank())
                ? request.revision().trim()
                : computeNextRevision(bomRepository.findByOrganizationIdAndProductIdOrderByCreatedAtDescIdDesc(
                        orgId, source.getProduct().getId()));

        Bom cloned = Bom.builder()
                .organization(source.getOrganization())
                .bomCode(getNextBomCode(orgId))
                .revision(nextRevision)
                .effectiveFrom(request != null ? request.effectiveFrom() : null)
                .effectiveTo(null)
                .defaultBom(false)
                .parentBom(source)
                .product(source.getProduct())
                .outputQuantity(source.getOutputQuantity())
                .expectedYieldPercent(source.getExpectedYieldPercent())
                .phantom(source.isPhantom())
                .unitOfMeasure(source.getUnitOfMeasure())
                .status(BomStatus.DRAFT)
                .notes(request != null && request.notes() != null && !request.notes().isBlank()
                        ? request.notes().trim()
                        : source.getNotes())
                .items(new ArrayList<>())
                .build();

        for (BomItem srcItem : source.getItems()) {
            cloned.getItems().add(BomItem.builder()
                    .bom(cloned)
                    .material(srcItem.getMaterial())
                    .quantity(srcItem.getQuantity())
                    .unitOfMeasure(srcItem.getUnitOfMeasure())
                    .build());
        }

        Bom saved = bomRepository.save(cloned);
        log.info("Cloned BOM {} ({}) into draft {} ({}) for org {}",
                source.getBomCode(), source.getRevision(), saved.getBomCode(), saved.getRevision(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public BomDiffResponse diffBoms(Long orgId, Long fromBomId, Long toBomId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Bom fromBom = bomRepository.findByIdAndOrganizationId(fromBomId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Source BOM not found with id: " + fromBomId));
        Bom toBom = bomRepository.findByIdAndOrganizationId(toBomId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Target BOM not found with id: " + toBomId));

        Map<Long, BomItem> fromByMat = new LinkedHashMap<>();
        for (BomItem item : fromBom.getItems()) {
            fromByMat.put(item.getMaterial().getId(), item);
        }
        Map<Long, BomItem> toByMat = new LinkedHashMap<>();
        for (BomItem item : toBom.getItems()) {
            toByMat.put(item.getMaterial().getId(), item);
        }

        Set<Long> allMaterialIds = new java.util.LinkedHashSet<>();
        allMaterialIds.addAll(fromByMat.keySet());
        allMaterialIds.addAll(toByMat.keySet());

        List<BomDiffResponse.BomDiffLine> lines = new ArrayList<>();
        int added = 0, removed = 0, changed = 0, unchanged = 0;

        for (Long matId : allMaterialIds) {
            BomItem f = fromByMat.get(matId);
            BomItem t = toByMat.get(matId);
            if (f == null && t != null) {
                added++;
                lines.add(new BomDiffResponse.BomDiffLine(
                        matId, t.getMaterial().getItemCode(), t.getMaterial().getName(), t.getUnitOfMeasure(),
                        BomDiffResponse.DiffType.ADDED, BigDecimal.ZERO, t.getQuantity(), t.getQuantity()));
            } else if (f != null && t == null) {
                removed++;
                lines.add(new BomDiffResponse.BomDiffLine(
                        matId, f.getMaterial().getItemCode(), f.getMaterial().getName(), f.getUnitOfMeasure(),
                        BomDiffResponse.DiffType.REMOVED, f.getQuantity(), BigDecimal.ZERO, f.getQuantity().negate()));
            } else if (f != null && t != null) {
                BigDecimal delta = t.getQuantity().subtract(f.getQuantity());
                boolean isSame = delta.compareTo(BigDecimal.ZERO) == 0;
                if (isSame) {
                    unchanged++;
                } else {
                    changed++;
                }
                lines.add(new BomDiffResponse.BomDiffLine(
                        matId, t.getMaterial().getItemCode(), t.getMaterial().getName(), t.getUnitOfMeasure(),
                        isSame ? BomDiffResponse.DiffType.UNCHANGED : BomDiffResponse.DiffType.CHANGED,
                        f.getQuantity(), t.getQuantity(), delta));
            }
        }

        return new BomDiffResponse(
                fromBom.getId(), fromBom.getBomCode(), normalizeRevision(fromBom.getRevision()),
                fromBom.getOutputQuantity(), normalizeYield(fromBom.getExpectedYieldPercent()),
                toBom.getId(), toBom.getBomCode(), normalizeRevision(toBom.getRevision()),
                toBom.getOutputQuantity(), normalizeYield(toBom.getExpectedYieldPercent()),
                added, removed, changed, unchanged, lines
        );
    }

    @Override
    @Transactional(readOnly = true)
    public Bom resolveEffectiveBomEntity(Long orgId, Long productId, LocalDate asOfDate) {
        LocalDate target = asOfDate != null ? asOfDate : LocalDate.now();
        List<Bom> actives = bomRepository
                .findByOrganizationIdAndProductIdAndStatusOrderByDefaultBomDescEffectiveFromDescIdDesc(
                        orgId, productId, BomStatus.ACTIVE);
        if (actives.isEmpty()) {
            return null;
        }
        return actives.stream()
                .filter(b -> isEffectiveOnDate(b, target))
                .sorted(Comparator
                        .comparing(Bom::isDefaultBom).reversed()
                        .thenComparing(Bom::getEffectiveFrom, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Bom::getId, Comparator.reverseOrder()))
                .findFirst()
                .orElse(null);
    }

    @Override
    public void validateAcyclicGraphForPromotion(Long orgId, Bom candidateBom) {
        validateAcyclicGraph(orgId, candidateBom);
    }

    @Override
    public boolean datesOverlap(LocalDate fromA, LocalDate toA, LocalDate fromB, LocalDate toB) {
        LocalDate aStart = fromA != null ? fromA : LocalDate.MIN;
        LocalDate aEnd = toA != null ? toA : LocalDate.MAX;
        LocalDate bStart = fromB != null ? fromB : LocalDate.MIN;
        LocalDate bEnd = toB != null ? toB : LocalDate.MAX;
        return !aEnd.isBefore(bStart) && !bEnd.isBefore(aStart);
    }

    private void validateAndAttachComponents(Long orgId, Item product, List<BomItemRequest> itemRequests, Bom bom) {
        if (itemRequests == null || itemRequests.isEmpty()) {
            return;
        }

        Set<Long> seenMaterialIds = new HashSet<>();

        for (BomItemRequest itemReq : itemRequests) {
            if (itemReq.getMaterialId() == null) {
                continue;
            }

            if (itemReq.getMaterialId().equals(product.getId())) {
                throw new IllegalArgumentException("The output product (" + product.getName()
                        + ") cannot be its own component material.");
            }

            if (!seenMaterialIds.add(itemReq.getMaterialId())) {
                Item duplicate = itemRepository.findByIdAndOrganizationId(itemReq.getMaterialId(), orgId).orElse(null);
                String dupName = duplicate != null ? duplicate.getName() : "ID " + itemReq.getMaterialId();
                throw new IllegalArgumentException("Duplicate component material: " + dupName
                        + ". Each material can only appear once in a BOM.");
            }

            Item material = itemRepository.findByIdAndOrganizationId(itemReq.getMaterialId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Component material not found with id: " + itemReq.getMaterialId()));

            if (!material.isActive()) {
                throw new IllegalArgumentException("Component material is inactive: " + material.getName());
            }

            if (itemReq.getQuantity() == null || itemReq.getQuantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Quantity must be greater than zero for material: " + material.getName());
            }

            BomItem bomItem = BomItem.builder()
                    .bom(bom)
                    .material(material)
                    .quantity(itemReq.getQuantity())
                    .unitOfMeasure(material.getUnitOfMeasure())
                    .build();

            bom.getItems().add(bomItem);
        }
    }

    private BomResponse mapToResponse(Bom bom) {
        List<BomItemResponse> itemResponses = bom.getItems().stream()
                .map(it -> BomItemResponse.builder()
                        .id(it.getId())
                        .materialId(it.getMaterial().getId())
                        .materialCode(it.getMaterial().getItemCode())
                        .materialName(it.getMaterial().getName())
                        .quantity(it.getQuantity())
                        .unitOfMeasure(it.getUnitOfMeasure())
                        .build())
                .collect(Collectors.toList());

        return BomResponse.builder()
                .id(bom.getId())
                .bomCode(bom.getBomCode())
                .revision(normalizeRevision(bom.getRevision()))
                .effectiveFrom(bom.getEffectiveFrom())
                .effectiveTo(bom.getEffectiveTo())
                .defaultBom(bom.isDefaultBom())
                .parentBomId(bom.getParentBom() != null ? bom.getParentBom().getId() : null)
                .parentBomCode(bom.getParentBom() != null ? bom.getParentBom().getBomCode() : null)
                .productId(bom.getProduct().getId())
                .productCode(bom.getProduct().getItemCode())
                .productName(bom.getProduct().getName())
                .outputQuantity(bom.getOutputQuantity())
                .expectedYieldPercent(bom.getExpectedYieldPercent() != null
                        ? bom.getExpectedYieldPercent()
                        : new BigDecimal("100.00"))
                .phantom(bom.isPhantom())
                .unitOfMeasure(bom.getUnitOfMeasure())
                .status(bom.getStatus())
                .notes(bom.getNotes())
                .totalComponents(bom.getItems().size())
                .createdAt(bom.getCreatedAt())
                .updatedAt(bom.getUpdatedAt())
                .items(itemResponses)
                .build();
    }

    private static BigDecimal normalizeYield(BigDecimal raw) {
        BigDecimal yield = raw != null ? raw : new BigDecimal("100.00");
        if (yield.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Expected yield percent must be greater than zero.");
        }
        if (yield.compareTo(new BigDecimal("200")) > 0) {
            throw new IllegalArgumentException("Expected yield percent cannot exceed 200.");
        }
        return yield.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    /** Rejects direct (A->A) and indirect (A->B->C->A) cycles across active BOMs before activation. */
    private void validateAcyclicGraph(Long orgId, Bom candidateBom) {
        if (candidateBom.getProduct() == null || candidateBom.getItems() == null) {
            return;
        }
        Set<Long> visiting = new java.util.LinkedHashSet<>();
        Set<Long> verifiedAcyclic = new HashSet<>();
        visiting.add(candidateBom.getProduct().getId());
        for (BomItem component : candidateBom.getItems()) {
            checkCycleDfs(orgId, candidateBom.getId(), component.getMaterial(), visiting, verifiedAcyclic);
        }
    }

    private void checkCycleDfs(
            Long orgId,
            Long candidateBomId,
            Item item,
            Set<Long> visiting,
            Set<Long> verifiedAcyclic) {
        if (item == null) {
            return;
        }
        Long itemId = item.getId();
        if (visiting.contains(itemId)) {
            throw new IllegalArgumentException(
                    "Circular BOM dependency detected involving " + item.getItemCode() + " (" + item.getName() + ").");
        }
        if (verifiedAcyclic.contains(itemId)) {
            return;
        }
        Bom childBom = bomRepository
                .findByOrganizationIdAndProductIdAndStatusOrderByDefaultBomDescEffectiveFromDescIdDesc(
                        orgId, itemId, BomStatus.ACTIVE)
                .stream()
                .filter(b -> candidateBomId == null || !candidateBomId.equals(b.getId()))
                .filter(b -> isEffectiveOnDate(b, LocalDate.now()))
                .findFirst()
                .orElse(null);
        if (childBom == null || childBom.getItems() == null || childBom.getItems().isEmpty()) {
            verifiedAcyclic.add(itemId);
            return;
        }
        visiting.add(itemId);
        for (BomItem childComponent : childBom.getItems()) {
            checkCycleDfs(orgId, candidateBomId, childComponent.getMaterial(), visiting, verifiedAcyclic);
        }
        visiting.remove(itemId);
        verifiedAcyclic.add(itemId);
    }

    private void assertNoOverlappingActiveBom(
            Long orgId,
            Long productId,
            Long excludeBomId,
            LocalDate effFrom,
            LocalDate effTo,
            String productName) {
        List<Bom> existingActives = bomRepository
                .findByOrganizationIdAndProductIdAndStatusOrderByDefaultBomDescEffectiveFromDescIdDesc(
                        orgId, productId, BomStatus.ACTIVE);
        for (Bom other : existingActives) {
            if (excludeBomId != null && excludeBomId.equals(other.getId())) {
                continue;
            }
            if (datesOverlap(effFrom, effTo, other.getEffectiveFrom(), other.getEffectiveTo())) {
                if (excludeBomId != null) {
                    throw new IllegalStateException("An active BOM already exists for product: " + productName
                            + ". Only one active BOM is allowed per product for overlapping effective dates. Please deactivate or use an ECO first.");
                }
                throw new IllegalStateException("An active BOM already exists for product: " + productName
                        + ". Only one active BOM is allowed per product. Please deactivate the existing BOM first.");
            }
        }
    }

    private static boolean isEffectiveOnDate(Bom bom, LocalDate target) {
        boolean afterStart = bom.getEffectiveFrom() == null || !target.isBefore(bom.getEffectiveFrom());
        boolean beforeEnd = bom.getEffectiveTo() == null || !target.isAfter(bom.getEffectiveTo());
        return afterStart && beforeEnd;
    }

    private static String normalizeRevision(String raw) {
        return (raw != null && !raw.trim().isEmpty()) ? raw.trim() : "Rev A";
    }

    private static String computeNextRevision(List<Bom> existingRevisions) {
        int maxIdx = 0;
        for (Bom b : existingRevisions) {
            String rev = normalizeRevision(b.getRevision());
            if (rev.startsWith("Rev ") && rev.length() == 5) {
                char c = rev.charAt(4);
                if (c >= 'A' && c <= 'Z') {
                    maxIdx = Math.max(maxIdx, c - 'A' + 1);
                }
            } else {
                maxIdx = Math.max(maxIdx, existingRevisions.size());
            }
        }
        int nextIdx = Math.max(1, maxIdx) + 1; // 1 -> Rev A, 2 -> Rev B
        if (nextIdx <= 26) {
            return "Rev " + (char) ('A' + nextIdx - 1);
        }
        return "Rev " + nextIdx;
    }
}
