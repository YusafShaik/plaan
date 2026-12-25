package com.mandren.service.impl;

import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateItemRequest;
import com.mandren.dto.request.GenerateItemVariantsRequest;
import com.mandren.dto.request.UpdateItemRequest;
import com.mandren.dto.response.ItemResponse;
import com.mandren.dto.response.ItemSummaryResponse;
import com.mandren.dto.response.ItemTypeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.Item;
import com.mandren.entity.ItemType;
import com.mandren.entity.Organization;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.ItemTypeRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.ItemService;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Optional;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class ItemServiceImpl implements ItemService {

    private final ItemRepository itemRepository;
    private final ItemTypeRepository itemTypeRepository;
    private final OrganizationRepository organizationRepository;
    private final com.mandren.service.ItemPrefixService itemPrefixService;
    private final com.mandren.service.ApprovalSubmissionService approvalSubmissionService;
    private final com.mandren.service.CustomFieldService customFieldService;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<ItemResponse> getItems(
            Long orgId, String search, Long typeId, Boolean active, Long parentItemId, Pageable pageable) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }

        Specification<Item> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (typeId != null) {
                predicates.add(cb.equal(root.get("itemType").get("id"), typeId));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (parentItemId != null) {
                predicates.add(cb.equal(root.get("parentItem").get("id"), parentItemId));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate nameLike = cb.like(cb.lower(root.get("name")), pattern);
                Predicate codeLike = cb.like(cb.lower(root.get("itemCode")), pattern);
                Predicate barcodeLike = cb.like(cb.lower(root.get("barcode")), pattern);
                Predicate hsnLike = cb.like(cb.lower(root.get("hsnCode")), pattern);
                predicates.add(cb.or(nameLike, codeLike, barcodeLike, hsnLike));
            }

            if (query != null && Long.class != query.getResultType() && long.class != query.getResultType()) {
                root.fetch("itemType", JoinType.INNER);
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Item> itemPage = itemRepository.findAll(spec, pageable);
        return PageResponse.from(itemPage.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public ItemSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        long total = itemRepository.countByOrganizationId(orgId);
        long active = itemRepository.countByOrganizationIdAndActive(orgId, true);
        long inactive = total - active;
        return new ItemSummaryResponse(total, active, inactive);
    }

    @Override
    @Transactional
    public ItemResponse createItem(Long orgId, CreateItemRequest request) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        String itemCode = request.itemCode().trim().toUpperCase();

        if (itemRepository.existsByOrganizationIdAndItemCodeIgnoreCase(orgId, itemCode)) {
            throw new IllegalArgumentException("Item code '" + itemCode + "' is already registered in this organization");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        ItemType itemType = resolveItemType(org, request.itemTypeId(), request.newItemTypeName());

        AlternateUom alt = normalizeAlternateUom(
                request.alternateUnitOfMeasure(), request.unitsPerAlternate(), request.unitOfMeasure().trim());

        Item item = Item.builder()
                .organization(org)
                .itemCode(itemCode)
                .name(request.name().trim())
                .itemType(itemType)
                .unitOfMeasure(request.unitOfMeasure().trim())
                .alternateUnitOfMeasure(alt.unit())
                .unitsPerAlternate(alt.factor())
                .hsnCode(normalizeHsn(request.hsnCode()))
                .defaultGstPercent(normalizeGstPercent(request.defaultGstPercent()))
                .barcode(normalizeBarcode(request.barcode()))
                .description(request.description() != null ? request.description().trim() : null)
                .reorderLevel(normalizeNonNegativeQty(request.reorderLevel(), "Reorder level"))
                .safetyStock(normalizeNonNegativeQty(request.safetyStock(), "Safety stock"))
                .maxStockLevel(normalizeNonNegativeQty(request.maxStockLevel(), "Max stock level"))
                .leadTimeDays(normalizeLeadTime(request.leadTimeDays()))
                .trackingMode(request.trackingMode() != null ? request.trackingMode() : com.mandren.entity.ItemTrackingMode.NONE)
                .active(request.active() == null || request.active())
                .sellingPrice(normalizeSellingPrice(request.sellingPrice()))
                .sellable(request.sellable() == null || request.sellable())
                .customFields(customFieldService.validateAndNormalize(orgId, "ITEM", request.customFields()))
                .build();

        Item saved = itemRepository.save(item);
        if (approvalSubmissionService.submitIfRequired(
                orgId,
                com.mandren.entity.ApprovalEntityType.ITEM,
                saved.getId(),
                saved.getItemCode(),
                "Item " + saved.getItemCode() + " · " + saved.getName(),
                null,
                saved.getCustomFields()).isPresent()) {
            saved.setActive(false);
            saved.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
            saved = itemRepository.save(saved);
        }
        itemPrefixService.recordCodeUsage(orgId, request.prefixId(), request.newPrefix(), saved.getItemCode());
        log.info("Created item {} ({}) for org id {}", saved.getName(), saved.getItemCode(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public ItemResponse updateItem(Long orgId, Long itemId, UpdateItemRequest request) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        Item item = itemRepository.findByIdAndOrganizationId(itemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemId));

        Organization org = item.getOrganization();
        ItemType itemType = resolveItemType(org, request.itemTypeId(), request.newItemTypeName());

        AlternateUom alt = normalizeAlternateUom(
                request.alternateUnitOfMeasure(), request.unitsPerAlternate(), request.unitOfMeasure().trim());

        item.setName(request.name().trim());
        item.setItemType(itemType);
        item.setUnitOfMeasure(request.unitOfMeasure().trim());
        item.setAlternateUnitOfMeasure(alt.unit());
        item.setUnitsPerAlternate(alt.factor());
        item.setHsnCode(normalizeHsn(request.hsnCode()));
        item.setDefaultGstPercent(normalizeGstPercent(request.defaultGstPercent()));
        item.setBarcode(normalizeBarcode(request.barcode()));
        item.setDescription(request.description() != null ? request.description().trim() : null);
        item.setReorderLevel(normalizeNonNegativeQty(request.reorderLevel(), "Reorder level"));
        item.setSafetyStock(normalizeNonNegativeQty(request.safetyStock(), "Safety stock"));
        item.setMaxStockLevel(normalizeNonNegativeQty(request.maxStockLevel(), "Max stock level"));
        item.setLeadTimeDays(normalizeLeadTime(request.leadTimeDays()));
        if (request.trackingMode() != null) {
            item.setTrackingMode(request.trackingMode());
        }
        if (request.active() != null) {
            if (Boolean.TRUE.equals(request.active())
                    && (item.getApprovalState() == com.mandren.entity.ApprovalState.PENDING_APPROVAL
                            || item.getApprovalState() == com.mandren.entity.ApprovalState.REJECTED)) {
                throw new IllegalStateException("Item is pending or rejected approval and cannot be activated.");
            }
            item.setActive(request.active());
        }
        item.setSellingPrice(normalizeSellingPrice(request.sellingPrice()));
        if (request.sellable() != null) {
            item.setSellable(request.sellable());
        }
        if (request.customFields() != null) {
            item.setCustomFields(customFieldService.validateAndNormalize(orgId, "ITEM", request.customFields()));
        }

        Item updated = itemRepository.save(item);
        log.info("Updated item {} (id: {}) for org id {}", updated.getItemCode(), itemId, orgId);

        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public List<ItemResponse> generateVariants(Long orgId, Long parentItemId, GenerateItemVariantsRequest request) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        Item parent = itemRepository.findByIdAndOrganizationId(parentItemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + parentItemId));
        if (parent.getParentItem() != null) {
            throw new IllegalArgumentException("Cannot generate variants from a variant SKU. Pick the style/parent item.");
        }
        if (!parent.isActive()
                || parent.getApprovalState() == com.mandren.entity.ApprovalState.PENDING_APPROVAL
                || parent.getApprovalState() == com.mandren.entity.ApprovalState.REJECTED) {
            throw new IllegalStateException("Parent item must be active and approved before generating variants.");
        }

        List<Map<String, String>> combos = cartesian(request.attributes());
        if (combos.isEmpty()) {
            throw new IllegalArgumentException("At least one attribute value is required");
        }
        if (combos.size() > 100) {
            throw new IllegalArgumentException("Variant matrix too large (max 100). Reduce attribute values.");
        }

        List<ItemResponse> created = new ArrayList<>();
        for (Map<String, String> attrs : combos) {
            String suffix = attrs.values().stream()
                    .map(this::slug)
                    .reduce((a, b) -> a + "-" + b)
                    .orElse("VAR");
            String code = (parent.getItemCode() + "-" + suffix).toUpperCase(Locale.ROOT);
            if (code.length() > 50) {
                code = code.substring(0, 50);
            }
            if (itemRepository.existsByOrganizationIdAndItemCodeIgnoreCase(orgId, code)) {
                continue; // skip existing combo
            }

            String attrLabel = attrs.entrySet().stream()
                    .map(e -> e.getValue())
                    .reduce((a, b) -> a + " / " + b)
                    .orElse("");
            String name = (parent.getName() + " · " + attrLabel).trim();
            if (name.length() > 120) {
                name = name.substring(0, 120);
            }

            Map<String, Object> attrMap = new LinkedHashMap<>(attrs);
            Item variant = Item.builder()
                    .organization(parent.getOrganization())
                    .itemCode(code)
                    .name(name)
                    .itemType(parent.getItemType())
                    .unitOfMeasure(parent.getUnitOfMeasure())
                    .alternateUnitOfMeasure(parent.getAlternateUnitOfMeasure())
                    .unitsPerAlternate(parent.getUnitsPerAlternate())
                    .hsnCode(parent.getHsnCode())
                    .parentItem(parent)
                    .variantAttributes(attrMap)
                    .sellingPrice(parent.getSellingPrice())
                    .sellable(parent.isSellable())
                    .active(true)
                    .build();
            Item saved = itemRepository.save(variant);
            if (approvalSubmissionService.submitIfRequired(
                    orgId,
                    com.mandren.entity.ApprovalEntityType.ITEM,
                    saved.getId(),
                    saved.getItemCode(),
                    "Item " + saved.getItemCode() + " · " + saved.getName(),
                    null,
                    saved.getCustomFields()).isPresent()) {
                saved.setActive(false);
                saved.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
                saved = itemRepository.save(saved);
            }
            created.add(mapToResponse(saved));
        }

        if (created.isEmpty()) {
            throw new IllegalStateException("No new variants created — all combinations already exist.");
        }
        log.info("Generated {} variants for parent {} org {}", created.size(), parent.getItemCode(), orgId);
        return created;
    }

    @Override
    @Transactional
    public ItemResponse toggleStatus(Long orgId, Long itemId) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        Item item = itemRepository.findByIdAndOrganizationId(itemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemId));

        if (!item.isActive()
                && (item.getApprovalState() == com.mandren.entity.ApprovalState.PENDING_APPROVAL
                        || item.getApprovalState() == com.mandren.entity.ApprovalState.REJECTED)) {
            throw new IllegalStateException("Item is pending or rejected approval and cannot be activated manually.");
        }

        item.setActive(!item.isActive());
        Item saved = itemRepository.save(item);
        log.info("Toggled item {} status to: {}", saved.getItemCode(), saved.isActive());

        return mapToResponse(saved);
    }

    private ItemType resolveItemType(Organization org, Long itemTypeId, String newItemTypeName) {
        if (itemTypeId != null) {
            return itemTypeRepository.findByIdAndOrganizationId(itemTypeId, org.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Item type not found with id: " + itemTypeId));
        }

        if (newItemTypeName != null && !newItemTypeName.isBlank()) {
            String trimmed = newItemTypeName.trim();
            return itemTypeRepository.findByOrganizationIdAndNameIgnoreCase(org.getId(), trimmed)
                    .orElseGet(() -> itemTypeRepository.save(
                            ItemType.builder()
                                    .organization(org)
                                    .name(trimmed)
                                    .build()
                    ));
        }

        throw new IllegalArgumentException("Either an existing itemTypeId or newItemTypeName must be provided");
    }

    private ItemResponse mapToResponse(Item item) {
        ItemTypeResponse typeResponse = new ItemTypeResponse(
                item.getItemType().getId(),
                item.getItemType().getName(),
                item.getItemType().getDescription()
        );

        Item parent = item.getParentItem();
        int variantCount = item.getParentItem() == null
                ? (int) itemRepository.countByParentItemId(item.getId())
                : 0;
        return new ItemResponse(
                item.getId(),
                item.getItemCode(),
                item.getName(),
                typeResponse,
                item.getUnitOfMeasure(),
                item.getAlternateUnitOfMeasure(),
                item.getUnitsPerAlternate(),
                item.getHsnCode(),
                item.getDefaultGstPercent(),
                item.getBarcode(),
                parent != null ? parent.getId() : null,
                parent != null ? parent.getItemCode() : null,
                item.getVariantAttributes() != null ? item.getVariantAttributes() : Map.of(),
                variantCount,
                item.getDescription(),
                item.getReorderLevel(),
                item.getSafetyStock(),
                item.getMaxStockLevel(),
                item.getLeadTimeDays(),
                item.getTrackingMode() != null ? item.getTrackingMode() : com.mandren.entity.ItemTrackingMode.NONE,
                item.isActive(),
                item.getSellingPrice(),
                item.isSellable(),
                item.getApprovalState() != null ? item.getApprovalState() : com.mandren.entity.ApprovalState.NOT_REQUIRED,
                item.getCustomFields() != null ? item.getCustomFields() : Map.of(),
                item.getCreatedAt()
        );
    }

    private List<Map<String, String>> cartesian(List<GenerateItemVariantsRequest.AttributeAxis> axes) {
        List<Map<String, String>> result = new ArrayList<>();
        result.add(new LinkedHashMap<>());
        for (GenerateItemVariantsRequest.AttributeAxis axis : axes) {
            String name = axis.name().trim();
            List<String> values = axis.values().stream()
                    .map(String::trim)
                    .filter(v -> !v.isEmpty())
                    .distinct()
                    .toList();
            if (name.isEmpty() || values.isEmpty()) {
                throw new IllegalArgumentException("Each attribute needs a name and at least one value");
            }
            List<Map<String, String>> next = new ArrayList<>();
            for (Map<String, String> prev : result) {
                for (String value : values) {
                    Map<String, String> copy = new LinkedHashMap<>(prev);
                    copy.put(name, value);
                    next.add(copy);
                }
            }
            result = next;
        }
        return result;
    }

    private String slug(String raw) {
        String s = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "-");
        s = s.replaceAll("^-+|-+$", "");
        return s.isEmpty() ? "X" : s;
    }

    private String normalizeHsn(String hsnCode) {
        if (hsnCode == null) return null;
        String trimmed = hsnCode.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private BigDecimal normalizeGstPercent(BigDecimal gstPercent) {
        if (gstPercent == null) return null;
        if (gstPercent.compareTo(BigDecimal.ZERO) < 0 || gstPercent.compareTo(new BigDecimal("100")) > 0) {
            throw new IllegalArgumentException("Default GST % must be between 0 and 100");
        }
        return gstPercent.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private String normalizeBarcode(String barcode) {
        if (barcode == null) return null;
        String trimmed = barcode.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    @Override
    @Transactional(readOnly = true)
    public ItemResponse lookupByCode(Long orgId, String rawCode, boolean activeOnly) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        String code = rawCode == null ? "" : rawCode.trim();
        if (code.isEmpty()) {
            return null;
        }

        Optional<Item> byBarcode = itemRepository.findFirstByOrganizationIdAndBarcodeIgnoreCase(orgId, code)
                .filter(it -> !activeOnly || it.isActive());
        if (byBarcode.isPresent()) {
            return mapToResponse(byBarcode.get());
        }

        Optional<Item> byItemCode = itemRepository.findFirstByOrganizationIdAndItemCodeIgnoreCase(orgId, code)
                .filter(it -> !activeOnly || it.isActive());
        if (byItemCode.isPresent()) {
            return mapToResponse(byItemCode.get());
        }

        if (code.chars().allMatch(Character::isDigit)) {
            long targetNum;
            try {
                targetNum = Long.parseLong(code);
            } catch (NumberFormatException ex) {
                return null;
            }
            List<Item> candidates = itemRepository
                    .findTop20ByOrganizationIdAndItemCodeIgnoreCaseEndingWithOrderByIdAsc(orgId, String.valueOf(targetNum))
                    .stream()
                    .filter(it -> !activeOnly || it.isActive())
                    .filter(it -> matchesTrailingNumber(it.getItemCode(), targetNum))
                    .toList();
            if (!candidates.isEmpty()) {
                Item preferred = candidates.stream()
                        .filter(it -> it.getItemCode() != null && it.getItemCode().toUpperCase().startsWith("ITM-"))
                        .findFirst()
                        .orElse(candidates.get(0));
                return mapToResponse(preferred);
            }
        }

        return null;
    }

    private boolean matchesTrailingNumber(String itemCode, long targetNum) {
        if (itemCode == null || itemCode.isBlank()) return false;
        int i = itemCode.length() - 1;
        while (i >= 0 && Character.isDigit(itemCode.charAt(i))) {
            i--;
        }
        if (i == itemCode.length() - 1) return false;
        try {
            return Long.parseLong(itemCode.substring(i + 1)) == targetNum;
        } catch (NumberFormatException ex) {
            return false;
        }
    }

    private BigDecimal normalizeSellingPrice(BigDecimal sellingPrice) {
        if (sellingPrice == null) return null;
        if (sellingPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Sales price must not be negative");
        }
        return sellingPrice.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private BigDecimal normalizeNonNegativeQty(BigDecimal value, String label) {
        if (value == null) return null;
        if (value.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException(label + " must not be negative");
        }
        return value.setScale(3, java.math.RoundingMode.HALF_UP);
    }

    private Integer normalizeLeadTime(Integer days) {
        if (days == null) return null;
        if (days < 0) {
            throw new IllegalArgumentException("Lead time days must not be negative");
        }
        return days;
    }

    private record AlternateUom(String unit, BigDecimal factor) {}

    private AlternateUom normalizeAlternateUom(String alternateUom, BigDecimal unitsPerAlternate, String baseUom) {
        String alt = alternateUom != null ? alternateUom.trim() : "";
        if (alt.isEmpty()) {
            return new AlternateUom(null, null);
        }
        if (unitsPerAlternate == null || unitsPerAlternate.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(
                    "Units per alternate must be greater than zero when alternate UOM is set");
        }
        if (alt.equalsIgnoreCase(baseUom)) {
            throw new IllegalArgumentException("Alternate UOM must differ from the base unit of measure");
        }
        return new AlternateUom(alt, unitsPerAlternate);
    }
}
