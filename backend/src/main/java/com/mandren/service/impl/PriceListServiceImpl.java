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
import com.mandren.dto.request.CreatePriceListRequest;
import com.mandren.dto.request.PriceListItemRequest;
import com.mandren.dto.request.UpdatePriceListRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.PriceListService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class PriceListServiceImpl implements PriceListService {

    private final PriceListRepository priceListRepository;
    private final PriceListItemRepository priceListItemRepository;
    private final OrganizationRepository organizationRepository;
    private final ItemRepository itemRepository;
    private final CustomerRepository customerRepository;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<PriceListResponse> getPriceLists(Long orgId, String search, Boolean active, Pageable pageable) {
        requireOrg(orgId);
        Specification<PriceList> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("code")), pattern),
                        cb.like(cb.lower(root.get("name")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<PriceList> page = priceListRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapSummary));
    }

    @Override
    @Transactional(readOnly = true)
    public PriceListResponse getById(Long orgId, Long id) {
        requireOrg(orgId);
        return mapDetail(find(orgId, id));
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextCode(Long orgId) {
        requireOrg(orgId);
        int max = priceListRepository.findMaxCodeNumberByOrganizationId(orgId);
        return String.format("PL-%03d", max + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PriceListResponse> listActive(Long orgId) {
        requireOrg(orgId);
        return priceListRepository.findByOrganizationIdAndActiveTrueOrderByNameAsc(orgId).stream()
                .map(this::mapSummary)
                .toList();
    }

    @Override
    @Transactional
    public PriceListResponse create(Long orgId, CreatePriceListRequest request) {
        requireOrg(orgId);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

        String code = request.code() != null && !request.code().isBlank()
                ? request.code().trim().toUpperCase()
                : getNextCode(orgId);
        if (priceListRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, code)) {
            throw new IllegalArgumentException("Price list code '" + code + "' already exists");
        }

        PriceList list = PriceList.builder()
                .organization(org)
                .code(code)
                .name(request.name().trim())
                .notes(trimToNull(request.notes()))
                .active(request.active() == null || request.active())
                .build();
        applyItems(orgId, list, request.items());
        PriceList saved = priceListRepository.save(list);
        log.info("Created price list {} for org {}", saved.getCode(), orgId);
        return mapDetail(saved);
    }

    @Override
    @Transactional
    public PriceListResponse update(Long orgId, Long id, UpdatePriceListRequest request) {
        requireOrg(orgId);
        PriceList list = find(orgId, id);
        list.setName(request.name().trim());
        list.setNotes(trimToNull(request.notes()));
        if (request.active() != null) {
            list.setActive(request.active());
        }
        list.clearItems();
        priceListRepository.saveAndFlush(list);
        applyItems(orgId, list, request.items());
        return mapDetail(priceListRepository.save(list));
    }

    @Override
    @Transactional
    public void delete(Long orgId, Long id) {
        requireOrg(orgId);
        PriceList list = find(orgId, id);
        priceListRepository.delete(list);
    }

    @Override
    @Transactional(readOnly = true)
    public ItemPriceLookupResponse lookupPrice(Long orgId, Long customerId, Long itemId) {
        requireOrg(orgId);
        Customer customer = customerRepository.findByIdAndOrganizationId(customerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        itemRepository.findByIdAndOrganizationId(itemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found"));

        PriceList priceList = customer.getPriceList();
        if (priceList == null || !priceList.isActive()) {
            return new ItemPriceLookupResponse(itemId, customerId, null, null, null, false);
        }
        return priceListItemRepository.findByOrgAndPriceListAndItem(orgId, priceList.getId(), itemId)
                .map(row -> new ItemPriceLookupResponse(
                        itemId,
                        customerId,
                        priceList.getId(),
                        priceList.getCode(),
                        row.getUnitPrice(),
                        true
                ))
                .orElse(new ItemPriceLookupResponse(
                        itemId, customerId, priceList.getId(), priceList.getCode(), null, false));
    }

    private void applyItems(Long orgId, PriceList list, List<PriceListItemRequest> items) {
        if (items == null || items.isEmpty()) {
            return;
        }
        Set<Long> seen = new HashSet<>();
        for (PriceListItemRequest req : items) {
            if (!seen.add(req.itemId())) {
                throw new IllegalArgumentException("Duplicate item in price list");
            }
            Item item = itemRepository.findByIdAndOrganizationId(req.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + req.itemId()));
            BigDecimal price = req.unitPrice().setScale(2, RoundingMode.HALF_UP);
            if (price.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Unit price cannot be negative");
            }
            list.addItem(PriceListItem.builder()
                    .item(item)
                    .unitPrice(price)
                    .build());
        }
    }

    private PriceList find(Long orgId, Long id) {
        return priceListRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Price list not found with id: " + id));
    }

    private PriceListResponse mapSummary(PriceList list) {
        return new PriceListResponse(
                list.getId(),
                list.getCode(),
                list.getName(),
                list.getNotes(),
                list.isActive(),
                list.getItems() != null ? list.getItems().size() : 0,
                List.of(),
                list.getCreatedAt(),
                list.getUpdatedAt()
        );
    }

    private PriceListResponse mapDetail(PriceList list) {
        List<PriceListItemResponse> items = list.getItems() == null ? List.of() : list.getItems().stream()
                .map(i -> new PriceListItemResponse(
                        i.getId(),
                        i.getItem().getId(),
                        i.getItem().getItemCode(),
                        i.getItem().getName(),
                        i.getItem().getUnitOfMeasure(),
                        i.getUnitPrice()
                ))
                .toList();
        return new PriceListResponse(
                list.getId(),
                list.getCode(),
                list.getName(),
                list.getNotes(),
                list.isActive(),
                items.size(),
                items,
                list.getCreatedAt(),
                list.getUpdatedAt()
        );
    }

    private void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}
