package com.mandren.service.impl;

import jakarta.persistence.criteria.Join;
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
import com.mandren.dto.request.CreateStockTransferRequest;
import com.mandren.dto.request.StockTransferItemRequest;
import com.mandren.dto.request.UpdateStockTransferRequest;
import com.mandren.dto.response.ItemOnHandStockResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.StockTransferItemResponse;
import com.mandren.dto.response.StockTransferResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.InventoryValuationService;
import com.mandren.service.StockAvailabilityService;
import com.mandren.service.StockLockService;
import com.mandren.service.StockTransferService;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class StockTransferServiceImpl implements StockTransferService {

    private final StockTransferRepository stockTransferRepository;
    private final StockTransferItemRepository stockTransferItemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final StockAvailabilityService stockAvailabilityService;
    private final OrganizationRepository organizationRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final StockLockService stockLockService;
    private final InventoryValuationService inventoryValuationService;
    private final com.mandren.service.WarehouseBinService warehouseBinService;

    private static final String ST_PREFIX = "ST-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<StockTransferResponse> getStockTransfers(
            Long orgId,
            String search,
            StockTransferStatus status,
            Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<StockTransfer> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate numberLike = cb.like(cb.lower(root.get("transferNumber")), pattern);
                Predicate fromNameLike = cb.like(cb.lower(root.get("fromWarehouse").get("name")), pattern);
                Predicate fromCodeLike = cb.like(cb.lower(root.get("fromWarehouse").get("warehouseCode")), pattern);
                Predicate toNameLike = cb.like(cb.lower(root.get("toWarehouse").get("name")), pattern);
                Predicate toCodeLike = cb.like(cb.lower(root.get("toWarehouse").get("warehouseCode")), pattern);
                Predicate notesLike = cb.like(cb.lower(root.get("notes")), pattern);

                if (query != null) {
                    query.distinct(true);
                }
                Join<StockTransfer, StockTransferItem> itemsJoin = root.join("items", JoinType.LEFT);
                Predicate itemNameLike = cb.like(cb.lower(itemsJoin.get("item").get("name")), pattern);
                Predicate itemCodeLike = cb.like(cb.lower(itemsJoin.get("item").get("itemCode")), pattern);

                predicates.add(cb.or(numberLike, fromNameLike, fromCodeLike, toNameLike, toCodeLike, notesLike, itemNameLike, itemCodeLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<StockTransfer> page = stockTransferRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public StockTransferResponse getStockTransferById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        StockTransfer st = stockTransferRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock transfer document not found with id: " + id));
        return mapToResponse(st);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextTransferNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = stockTransferRepository.findMaxTransferNumberByOrganizationId(orgId);
        return String.format("%s%03d", ST_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ItemOnHandStockResponse> getWarehouseStock(Long orgId, Long warehouseId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        Warehouse wh = warehouseRepository.findByIdAndOrganizationId(warehouseId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found with id: " + warehouseId));

        List<Item> activeItems = itemRepository.findByOrganizationIdAndActiveTrue(orgId);
        List<ItemOnHandStockResponse> result = new ArrayList<>();

        for (Item item : activeItems) {
            BigDecimal onHand = stockAvailabilityService.getAvailable(orgId, item.getId(), wh.getId());
            result.add(ItemOnHandStockResponse.builder()
                    .itemId(item.getId())
                    .itemCode(item.getItemCode())
                    .itemName(item.getName())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .onHandQuantity(onHand)
                    .build());
        }

        return result;
    }

    @Override
    @Transactional
    public StockTransferResponse createStockTransfer(Long orgId, CreateStockTransferRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        if (request.getFromWarehouseId().equals(request.getToWarehouseId())) {
            boolean hasBinToBin = request.getItems() != null && !request.getItems().isEmpty()
                    && request.getItems().stream().allMatch(it ->
                            it.getFromBinId() != null && it.getToBinId() != null
                                    && !it.getFromBinId().equals(it.getToBinId()));
            if (!hasBinToBin) {
                throw new IllegalArgumentException(
                        "Source and destination warehouses must be different unless performing a bin-to-bin transfer with distinct bins");
            }
        }

        Warehouse fromWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getFromWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Source warehouse not found with id: " + request.getFromWarehouseId()));

        Warehouse toWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getToWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Destination warehouse not found with id: " + request.getToWarehouseId()));

        if (!fromWarehouse.isActive()) {
            throw new IllegalArgumentException("Source warehouse '" + fromWarehouse.getName() + "' is inactive");
        }
        if (!toWarehouse.isActive()) {
            throw new IllegalArgumentException("Destination warehouse '" + toWarehouse.getName() + "' is inactive");
        }

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("At least one item is required");
        }

        String stNumber = request.getTransferNumber();
        if (stNumber == null || stNumber.trim().isBlank()) {
            stNumber = getNextTransferNumber(orgId);
        } else {
            stNumber = stNumber.trim();
            if (stockTransferRepository.existsByOrganizationIdAndTransferNumber(orgId, stNumber)) {
                throw new IllegalArgumentException("Stock transfer number already exists: " + stNumber);
            }
        }

        StockTransfer transfer = StockTransfer.builder()
                .organization(org)
                .transferNumber(stNumber)
                .fromWarehouse(fromWarehouse)
                .toWarehouse(toWarehouse)
                .transferDate(request.getTransferDate())
                .notes(request.getNotes() != null ? request.getNotes().trim() : null)
                .status(StockTransferStatus.DRAFT)
                .build();

        populateAndValidateItems(orgId, fromWarehouse, toWarehouse, transfer, request.getItems(), Boolean.TRUE.equals(request.getPostImmediately()));

        StockTransfer saved = stockTransferRepository.save(transfer);

        if (Boolean.TRUE.equals(request.getPostImmediately())) {
            return postStockTransfer(orgId, saved.getId());
        }

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public StockTransferResponse updateStockTransfer(Long orgId, Long id, UpdateStockTransferRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        StockTransfer transfer = stockTransferRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock transfer document not found with id: " + id));

        if (transfer.getStatus() != StockTransferStatus.DRAFT) {
            throw new IllegalArgumentException("Only draft stock transfer documents can be edited");
        }

        if (request.getFromWarehouseId().equals(request.getToWarehouseId())) {
            boolean hasBinToBin = request.getItems() != null && !request.getItems().isEmpty()
                    && request.getItems().stream().allMatch(it ->
                            it.getFromBinId() != null && it.getToBinId() != null
                                    && !it.getFromBinId().equals(it.getToBinId()));
            if (!hasBinToBin) {
                throw new IllegalArgumentException(
                        "Source and destination warehouses must be different unless performing a bin-to-bin transfer with distinct bins");
            }
        }

        Warehouse fromWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getFromWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Source warehouse not found with id: " + request.getFromWarehouseId()));

        Warehouse toWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getToWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Destination warehouse not found with id: " + request.getToWarehouseId()));

        if (!fromWarehouse.isActive()) {
            throw new IllegalArgumentException("Source warehouse '" + fromWarehouse.getName() + "' is inactive");
        }
        if (!toWarehouse.isActive()) {
            throw new IllegalArgumentException("Destination warehouse '" + toWarehouse.getName() + "' is inactive");
        }

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("At least one item is required");
        }

        transfer.setFromWarehouse(fromWarehouse);
        transfer.setToWarehouse(toWarehouse);
        transfer.setTransferDate(request.getTransferDate());
        transfer.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);

        transfer.clearItems();
        populateAndValidateItems(orgId, fromWarehouse, toWarehouse, transfer, request.getItems(), false);

        StockTransfer saved = stockTransferRepository.save(transfer);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public StockTransferResponse postStockTransfer(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        StockTransfer transfer = stockTransferRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock transfer document not found with id: " + id));

        if (transfer.getStatus() == StockTransferStatus.POSTED) {
            throw new IllegalArgumentException("Stock transfer document is already posted");
        }
        if (transfer.getStatus() == StockTransferStatus.CANCELLED) {
            throw new IllegalArgumentException("Cancelled stock transfer documents cannot be posted");
        }

        Warehouse fromWarehouse = transfer.getFromWarehouse();
        Warehouse toWarehouse = transfer.getToWarehouse();

        if (fromWarehouse.getId().equals(toWarehouse.getId())) {
            boolean validBinMove = !transfer.getItems().isEmpty() && transfer.getItems().stream().allMatch(it ->
                    it.getFromBin() != null && it.getToBin() != null
                            && !it.getFromBin().getId().equals(it.getToBin().getId()));
            if (!validBinMove) {
                throw new IllegalArgumentException(
                        "Source and destination warehouses must be different unless performing a bin-to-bin transfer with distinct bins");
            }
        }
        if (!fromWarehouse.isActive()) {
            throw new IllegalArgumentException("Source warehouse '" + fromWarehouse.getName() + "' is inactive");
        }
        if (!toWarehouse.isActive()) {
            throw new IllegalArgumentException("Destination warehouse '" + toWarehouse.getName() + "' is inactive");
        }

        // Re-validate stock availability for each item in source warehouse
        for (StockTransferItem item : transfer.getItems()) {
            Item it = item.getItem();
            if (!it.isActive()) {
                throw new IllegalArgumentException("Item '" + it.getName() + "' is inactive");
            }
            stockLockService.lockItemWarehouse(transfer.getOrganization(), it, fromWarehouse);
            BigDecimal available = stockAvailabilityService.getAvailable(orgId, it.getId(), fromWarehouse.getId());
            if (available.compareTo(item.getTransferQuantity()) < 0) {
                throw new IllegalArgumentException("Insufficient stock for item " + it.getItemCode() + " (" + it.getName() + ") in " + fromWarehouse.getName() + ". Available: " + available + " " + item.getUnitOfMeasure() + ", Requested: " + item.getTransferQuantity() + " " + item.getUnitOfMeasure());
            }
        }

        // Generate incoming and outgoing movements atomically
        List<StockMovement> movements = new ArrayList<>();
        for (StockTransferItem item : transfer.getItems()) {
            // 1. Outgoing movement from Source Warehouse
            StockMovement outMovement = StockMovement.builder()
                    .organization(transfer.getOrganization())
                    .warehouse(fromWarehouse)
                    .bin(item.getFromBin())
                    .item(item.getItem())
                    .stockTransfer(transfer)
                    .goodsReceipt(null)
                    .purchaseOrder(null)
                    .openingStock(null)
                    .movementType("TRANSFER_OUT")
                    .quantity(item.getTransferQuantity())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .movementDate(transfer.getTransferDate())
                    .referenceNumber(transfer.getTransferNumber())
                    .build();
            StockMovement savedOut = inventoryValuationService.recordOutbound(outMovement);
            movements.add(savedOut);

            // 2. Incoming movement to Destination Warehouse carrying exact transferred unit cost
            StockMovement inMovement = StockMovement.builder()
                    .organization(transfer.getOrganization())
                    .warehouse(toWarehouse)
                    .bin(item.getToBin())
                    .item(item.getItem())
                    .stockTransfer(transfer)
                    .goodsReceipt(null)
                    .purchaseOrder(null)
                    .openingStock(null)
                    .movementType("TRANSFER_IN")
                    .quantity(item.getTransferQuantity())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .movementDate(transfer.getTransferDate())
                    .referenceNumber(transfer.getTransferNumber())
                    .build();
            movements.add(inventoryValuationService.recordInbound(inMovement, savedOut.getUnitCost()));
        }

        transfer.setStatus(StockTransferStatus.POSTED);
        StockTransfer saved = stockTransferRepository.save(transfer);

        log.info("Posted stock transfer {} with {} movements between {} and {} for org {}",
                saved.getTransferNumber(), movements.size(), fromWarehouse.getWarehouseCode(), toWarehouse.getWarehouseCode(), orgId);

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public StockTransferResponse cancelStockTransfer(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        StockTransfer transfer = stockTransferRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock transfer document not found with id: " + id));

        if (transfer.getStatus() != StockTransferStatus.DRAFT) {
            throw new IllegalArgumentException("Only draft stock transfer documents can be cancelled");
        }

        transfer.setStatus(StockTransferStatus.CANCELLED);
        StockTransfer saved = stockTransferRepository.save(transfer);
        return mapToResponse(saved);
    }

    private void populateAndValidateItems(Long orgId, Warehouse fromWarehouse, Warehouse toWarehouse, StockTransfer transfer, List<StockTransferItemRequest> itemRequests, boolean validateStockImmediately) {
        Set<String> seenKeys = new HashSet<>();

        for (StockTransferItemRequest itemReq : itemRequests) {
            if (itemReq.getItemId() == null) {
                throw new IllegalArgumentException("Item is required for all line items");
            }

            WarehouseBin fromBin = warehouseBinService.resolveBin(orgId, fromWarehouse.getId(), itemReq.getFromBinId());
            WarehouseBin toBin = warehouseBinService.resolveBin(orgId, toWarehouse.getId(), itemReq.getToBinId());
            if (fromWarehouse.getId().equals(toWarehouse.getId())
                    && (fromBin == null || toBin == null || fromBin.getId().equals(toBin.getId()))) {
                throw new IllegalArgumentException("Same-warehouse transfer requires distinct source and destination bins");
            }

            String lineKey = itemReq.getItemId() + ":" + (fromBin != null ? fromBin.getId() : 0) + ":" + (toBin != null ? toBin.getId() : 0);
            if (!seenKeys.add(lineKey)) {
                throw new IllegalArgumentException("Duplicate item and bin pairs within the same transfer are not allowed");
            }

            if (itemReq.getTransferQuantity() == null || itemReq.getTransferQuantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Transfer quantity must be greater than zero");
            }

            Item item = itemRepository.findByIdAndOrganizationId(itemReq.getItemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + itemReq.getItemId()));

            if (!item.isActive()) {
                throw new IllegalArgumentException("Item '" + item.getName() + "' is inactive");
            }

            if (validateStockImmediately) {
                BigDecimal available = stockAvailabilityService.getAvailable(orgId, item.getId(), fromWarehouse.getId());
                if (available.compareTo(itemReq.getTransferQuantity()) < 0) {
                    throw new IllegalArgumentException("Insufficient stock for item " + item.getItemCode() + " (" + item.getName() + ") in " + fromWarehouse.getName() + ". Available: " + available + " " + item.getUnitOfMeasure() + ", Requested: " + itemReq.getTransferQuantity() + " " + item.getUnitOfMeasure());
                }
                if (fromBin != null) {
                    BigDecimal binBal = stockMovementRepository.getCurrentStockForItemWarehouseAndBin(
                            orgId, item.getId(), fromWarehouse.getId(), fromBin.getId());
                    if (binBal == null || binBal.compareTo(itemReq.getTransferQuantity()) < 0) {
                        throw new IllegalArgumentException("Insufficient stock in bin " + fromBin.getBinCode()
                                + " for item " + item.getItemCode() + ". Available in bin: "
                                + (binBal != null ? binBal : BigDecimal.ZERO) + ", Requested: " + itemReq.getTransferQuantity());
                    }
                }
            }

            StockTransferItem transferItem = StockTransferItem.builder()
                    .item(item)
                    .transferQuantity(itemReq.getTransferQuantity())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .fromBin(fromBin)
                    .toBin(toBin)
                    .build();

            transfer.addItem(transferItem);
        }
    }

    private StockTransferResponse mapToResponse(StockTransfer st) {
        BigDecimal totalQty = BigDecimal.ZERO;
        List<StockTransferItemResponse> itemResponses = new ArrayList<>();

        for (StockTransferItem item : st.getItems()) {
            totalQty = totalQty.add(item.getTransferQuantity());
            BigDecimal onHand = stockAvailabilityService.getAvailable(
                    st.getOrganization().getId(),
                    item.getItem().getId(),
                    st.getFromWarehouse().getId()
            );

            itemResponses.add(StockTransferItemResponse.builder()
                    .id(item.getId())
                    .itemId(item.getItem().getId())
                    .itemCode(item.getItem().getItemCode())
                    .itemName(item.getItem().getName())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .transferQuantity(item.getTransferQuantity())
                    .onHandInSource(onHand)
                    .build());
        }

        return StockTransferResponse.builder()
                .id(st.getId())
                .transferNumber(st.getTransferNumber())
                .fromWarehouseId(st.getFromWarehouse().getId())
                .fromWarehouseCode(st.getFromWarehouse().getWarehouseCode())
                .fromWarehouseName(st.getFromWarehouse().getName())
                .toWarehouseId(st.getToWarehouse().getId())
                .toWarehouseCode(st.getToWarehouse().getWarehouseCode())
                .toWarehouseName(st.getToWarehouse().getName())
                .transferDate(st.getTransferDate())
                .notes(st.getNotes())
                .status(st.getStatus())
                .totalItems(st.getItems().size())
                .totalQuantity(totalQty)
                .items(itemResponses)
                .createdAt(st.getCreatedAt())
                .updatedAt(st.getUpdatedAt())
                .build();
    }
}
