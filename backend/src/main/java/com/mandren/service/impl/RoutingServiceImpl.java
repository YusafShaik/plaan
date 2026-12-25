package com.mandren.service.impl;

import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateRoutingRequest;
import com.mandren.dto.request.RoutingOperationRequest;
import com.mandren.dto.request.UpdateRoutingRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.RoutingOperationResponse;
import com.mandren.dto.response.RoutingResponse;
import com.mandren.entity.Item;
import com.mandren.entity.Organization;
import com.mandren.entity.Routing;
import com.mandren.entity.RoutingOperation;
import com.mandren.entity.RoutingStatus;
import com.mandren.entity.WorkCenter;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.RoutingRepository;
import com.mandren.repository.WorkCenterRepository;
import com.mandren.service.RoutingService;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class RoutingServiceImpl implements RoutingService {

    private static final String CODE_PREFIX = "RTG-";

    private final RoutingRepository routingRepository;
    private final WorkCenterRepository workCenterRepository;
    private final ItemRepository itemRepository;
    private final OrganizationRepository organizationRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<RoutingResponse> getRoutings(
            Long orgId, String search, RoutingStatus status, Pageable pageable) {
        requireOrg(orgId);
        Specification<Routing> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                var product = root.join("product", JoinType.INNER);
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("routingCode")), pattern),
                        cb.like(cb.lower(product.get("itemCode")), pattern),
                        cb.like(cb.lower(product.get("name")), pattern)
                ));
            }
            if (query != null && Long.class != query.getResultType() && long.class != query.getResultType()) {
                root.fetch("product", JoinType.INNER);
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<Routing> page = routingRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapSummary));
    }

    @Override
    @Transactional(readOnly = true)
    public RoutingResponse getById(Long orgId, Long id) {
        requireOrg(orgId);
        return mapDetail(find(orgId, id));
    }

    @Override
    @Transactional(readOnly = true)
    public RoutingResponse getActiveForProduct(Long orgId, Long productId) {
        requireOrg(orgId);
        return routingRepository
                .findByOrganizationIdAndProductIdAndStatus(orgId, productId, RoutingStatus.ACTIVE)
                .map(this::mapDetail)
                .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextCode(Long orgId) {
        requireOrg(orgId);
        int max = routingRepository.findMaxRoutingNumberByOrganizationId(orgId);
        return String.format("%s%03d", CODE_PREFIX, max + 1);
    }

    @Override
    @Transactional
    public RoutingResponse create(Long orgId, CreateRoutingRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
        Item product = resolveProduct(orgId, request.productId());

        String code = request.routingCode() == null || request.routingCode().isBlank()
                || request.routingCode().startsWith("RTG-...")
                ? getNextCode(orgId)
                : request.routingCode().trim().toUpperCase(Locale.ROOT);
        if (routingRepository.existsByOrganizationIdAndRoutingCode(orgId, code)) {
            throw new IllegalArgumentException("Routing code already exists: " + code);
        }

        RoutingStatus target = request.saveAndActivate() ? RoutingStatus.ACTIVE : RoutingStatus.DRAFT;
        List<RoutingOperationRequest> ops = request.operations() != null ? request.operations() : List.of();
        if (target == RoutingStatus.ACTIVE) {
            validateActivate(orgId, product, ops, null);
        }

        Routing routing = Routing.builder()
                .organization(org)
                .routingCode(code)
                .product(product)
                .status(target)
                .enforceSequence(request.enforceSequence())
                .notes(blankToNull(request.notes()))
                .operations(new ArrayList<>())
                .build();
        attachOperations(orgId, routing, ops);
        Routing saved = routingRepository.save(routing);
        log.info("Created routing {} status {} org {}", saved.getRoutingCode(), saved.getStatus(), orgId);
        return mapDetail(saved);
    }

    @Override
    @Transactional
    public RoutingResponse update(Long orgId, Long id, UpdateRoutingRequest request) {
        requireOrg(orgId);
        Routing routing = find(orgId, id);
        if (routing.getStatus() == RoutingStatus.INACTIVE) {
            throw new IllegalStateException("Inactive routing cannot be edited.");
        }
        if (routing.getStatus() == RoutingStatus.ACTIVE && !request.saveAndActivate()) {
            throw new IllegalStateException("Active routing cannot be modified. Deactivate first or save as activate.");
        }

        Item product = resolveProduct(orgId, request.productId());
        List<RoutingOperationRequest> ops = request.operations() != null ? request.operations() : List.of();
        RoutingStatus target = request.saveAndActivate() ? RoutingStatus.ACTIVE : RoutingStatus.DRAFT;
        if (target == RoutingStatus.ACTIVE) {
            validateActivate(orgId, product, ops, routing.getId());
        }

        routing.setProduct(product);
        routing.setNotes(blankToNull(request.notes()));
        routing.setStatus(target);
        routing.setEnforceSequence(request.enforceSequence());
        routing.getOperations().clear();
        attachOperations(orgId, routing, ops);
        return mapDetail(routingRepository.save(routing));
    }

    @Override
    @Transactional
    public RoutingResponse activate(Long orgId, Long id) {
        requireOrg(orgId);
        Routing routing = find(orgId, id);
        if (routing.getStatus() == RoutingStatus.ACTIVE) {
            return mapDetail(routing);
        }
        if (routing.getOperations().isEmpty()) {
            throw new IllegalArgumentException("At least one operation is required to activate a routing.");
        }
        if (routingRepository.existsByOrganizationIdAndProductIdAndStatus(
                orgId, routing.getProduct().getId(), RoutingStatus.ACTIVE)) {
            throw new IllegalStateException(
                    "An active routing already exists for product: " + routing.getProduct().getName());
        }
        routing.setStatus(RoutingStatus.ACTIVE);
        return mapDetail(routingRepository.save(routing));
    }

    @Override
    @Transactional
    public RoutingResponse deactivate(Long orgId, Long id) {
        requireOrg(orgId);
        Routing routing = find(orgId, id);
        routing.setStatus(RoutingStatus.INACTIVE);
        return mapDetail(routingRepository.save(routing));
    }

    @Override
    @Transactional
    public void deleteDraft(Long orgId, Long id) {
        requireOrg(orgId);
        Routing routing = find(orgId, id);
        if (routing.getStatus() != RoutingStatus.DRAFT) {
            throw new IllegalStateException("Only draft routings can be deleted.");
        }
        routingRepository.delete(routing);
    }

    private void validateActivate(
            Long orgId, Item product, List<RoutingOperationRequest> ops, Long excludeId) {
        if (ops == null || ops.isEmpty()) {
            throw new IllegalArgumentException("At least one operation is required to activate a routing.");
        }
        boolean exists = excludeId == null
                ? routingRepository.existsByOrganizationIdAndProductIdAndStatus(
                        orgId, product.getId(), RoutingStatus.ACTIVE)
                : routingRepository.existsByOrganizationIdAndProductIdAndStatusAndIdNot(
                        orgId, product.getId(), RoutingStatus.ACTIVE, excludeId);
        if (exists) {
            throw new IllegalStateException(
                    "An active routing already exists for product: " + product.getName()
                            + ". Deactivate it first.");
        }
    }

    private void attachOperations(Long orgId, Routing routing, List<RoutingOperationRequest> ops) {
        int seq = 1;
        for (RoutingOperationRequest req : ops) {
            WorkCenter wc = workCenterRepository.findByIdAndOrganizationId(req.workCenterId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Work center not found with id: " + req.workCenterId()));
            if (!wc.isActive()) {
                throw new IllegalArgumentException("Work center is inactive: " + wc.getCode());
            }
            String name = req.operationName() != null ? req.operationName().trim() : "";
            if (name.isEmpty()) {
                throw new IllegalArgumentException("Operation name is required");
            }
            int sequence = req.sequenceNo() != null && req.sequenceNo() > 0 ? req.sequenceNo() : seq;
            BigDecimal mins = req.standardMinutes() != null ? req.standardMinutes() : BigDecimal.ZERO;
            if (mins.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Standard minutes cannot be negative");
            }
            RoutingOperation op = RoutingOperation.builder()
                    .routing(routing)
                    .sequenceNo(sequence)
                    .operationName(name)
                    .workCenter(wc)
                    .standardMinutes(mins)
                    .ipqcRequired(Boolean.TRUE.equals(req.ipqcRequired()))
                    .notes(blankToNull(req.notes()))
                    .build();
            routing.getOperations().add(op);
            seq++;
        }
    }

    private Item resolveProduct(Long orgId, Long productId) {
        Item product = itemRepository.findByIdAndOrganizationId(productId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + productId));
        if (!product.isActive()) {
            throw new IllegalArgumentException("Cannot create routing for inactive product: " + product.getName());
        }
        return product;
    }

    private Routing find(Long orgId, Long id) {
        return routingRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Routing not found with id: " + id));
    }

    private RoutingResponse mapSummary(Routing r) {
        return new RoutingResponse(
                r.getId(),
                r.getRoutingCode(),
                r.getProduct().getId(),
                r.getProduct().getItemCode(),
                r.getProduct().getName(),
                r.getStatus(),
                r.isEnforceSequence(),
                r.getNotes(),
                r.getOperations() != null ? r.getOperations().size() : 0,
                r.getCreatedAt(),
                r.getUpdatedAt(),
                List.of()
        );
    }

    private RoutingResponse mapDetail(Routing r) {
        List<RoutingOperationResponse> ops = r.getOperations() == null ? List.of() : r.getOperations().stream()
                .sorted((a, b) -> Integer.compare(a.getSequenceNo(), b.getSequenceNo()))
                .map(op -> new RoutingOperationResponse(
                        op.getId(),
                        op.getSequenceNo(),
                        op.getOperationName(),
                        op.getWorkCenter().getId(),
                        op.getWorkCenter().getCode(),
                        op.getWorkCenter().getName(),
                        op.getStandardMinutes(),
                        op.isIpqcRequired(),
                        op.getNotes()
                ))
                .toList();
        return new RoutingResponse(
                r.getId(),
                r.getRoutingCode(),
                r.getProduct().getId(),
                r.getProduct().getItemCode(),
                r.getProduct().getName(),
                r.getStatus(),
                r.isEnforceSequence(),
                r.getNotes(),
                ops.size(),
                r.getCreatedAt(),
                r.getUpdatedAt(),
                ops
        );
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
