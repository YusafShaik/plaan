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
import com.mandren.dto.request.CloseProductionOrderRequest;
import com.mandren.dto.request.CompleteOperationRequest;
import com.mandren.dto.request.CompleteProductionOrderRequest;
import com.mandren.dto.request.CreateMtoProductionOrderRequest;
import com.mandren.dto.request.CreateProductionOrderRequest;
import com.mandren.dto.request.StartOperationRequest;
import com.mandren.dto.request.UpdateProductionOrderRequest;
import com.mandren.dto.response.MaterialAvailabilityItemResponse;
import com.mandren.dto.response.MaterialReconciliationItemResponse;
import com.mandren.dto.response.MaterialRequirementPreviewResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.ProductionOrderAvailabilityResponse;
import com.mandren.dto.response.ProductionOrderClosureValidationResponse;
import com.mandren.dto.response.ProductionOrderItemResponse;
import com.mandren.dto.response.ProductionOrderOperationResponse;
import com.mandren.dto.response.ProductionOrderResponse;
import com.mandren.entity.Bom;
import com.mandren.entity.BomItem;
import com.mandren.entity.BomStatus;
import com.mandren.entity.InProcessInspection;
import com.mandren.entity.IpqcDisposition;
import com.mandren.entity.Item;
import com.mandren.entity.MaterialConsumptionStatus;
import com.mandren.entity.MaterialIssueStatus;
import com.mandren.entity.MaterialReturnStatus;
import com.mandren.entity.Organization;
import com.mandren.entity.ProductionOrder;
import com.mandren.entity.ProductionOrderItem;
import com.mandren.entity.ProductionOrderOperation;
import com.mandren.entity.ProductionOrderOperationStatus;
import com.mandren.entity.ProductionOrderStatus;
import com.mandren.entity.ProductionReceiptStatus;
import com.mandren.entity.Routing;
import com.mandren.entity.RoutingOperation;
import com.mandren.entity.RoutingStatus;
import com.mandren.entity.SalesOrder;
import com.mandren.entity.SalesOrderItem;
import com.mandren.entity.SalesOrderStatus;
import com.mandren.entity.StockReservationRefType;
import com.mandren.entity.User;
import com.mandren.entity.Warehouse;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.dto.response.MaterialTransactionResponse;
import com.mandren.entity.MaterialConsumption;
import com.mandren.entity.MaterialConsumptionItem;
import com.mandren.entity.MaterialIssue;
import com.mandren.entity.MaterialIssueItem;
import com.mandren.entity.MaterialReturn;
import com.mandren.entity.MaterialReturnItem;
import com.mandren.repository.BomRepository;
import com.mandren.repository.InProcessInspectionRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.MaterialConsumptionRepository;
import com.mandren.repository.MaterialIssueRepository;
import com.mandren.repository.MaterialReturnRepository;
import com.mandren.repository.OrganizationConfigRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.ProductionOrderOperationRepository;
import com.mandren.repository.ProductionReceiptRepository;
import com.mandren.repository.ProductionOrderRepository;
import com.mandren.repository.RoutingRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.UserRepository;
import com.mandren.repository.WarehouseRepository;
import com.mandren.service.FinishedGoodsInspectionService;
import com.mandren.service.BomService;
import com.mandren.service.ProductionJobCostingService;
import com.mandren.service.ProductionOrderService;
import com.mandren.service.StockAvailabilityService;
import com.mandren.service.StockReservationService;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ProductionOrderServiceImpl implements ProductionOrderService {

    private static final String MO_PREFIX = "MO-";

    private final ProductionOrderRepository productionOrderRepository;
    private final BomRepository bomRepository;
    private final BomService bomService;
    private final ItemRepository itemRepository;
    private final WarehouseRepository warehouseRepository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationConfigRepository orgConfigRepository;
    private final UserRepository userRepository;
    private final RoutingRepository routingRepository;
    private final InProcessInspectionRepository inProcessInspectionRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final ProductionOrderOperationRepository productionOrderOperationRepository;
    private final StockMovementRepository stockMovementRepository;
    private final StockAvailabilityService stockAvailabilityService;
    private final StockReservationService stockReservationService;
    private final MaterialIssueRepository materialIssueRepository;
    private final MaterialConsumptionRepository materialConsumptionRepository;
    private final MaterialReturnRepository materialReturnRepository;
    private final ProductionReceiptRepository productionReceiptRepository;
    private final FinishedGoodsInspectionService finishedGoodsInspectionService;
    private final ProductionJobCostingService productionJobCostingService;
    private final com.mandren.service.AuditLogService auditLogService;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<ProductionOrderResponse> getProductionOrders(
            Long orgId,
            String search,
            ProductionOrderStatus status,
            Pageable pageable
    ) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<ProductionOrder> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (search != null && !search.trim().isEmpty()) {
                String searchPattern = "%" + search.trim().toLowerCase() + "%";
                Predicate orderNumMatch = cb.like(cb.lower(root.get("orderNumber")), searchPattern);
                Predicate productCodeMatch = cb.like(cb.lower(root.get("product").get("itemCode")), searchPattern);
                Predicate productNameMatch = cb.like(cb.lower(root.get("product").get("name")), searchPattern);
                predicates.add(cb.or(orderNumMatch, productCodeMatch, productNameMatch));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<ProductionOrder> page = productionOrderRepository.findAll(spec, pageable);
        List<ProductionOrderResponse> content = page.getContent().stream()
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
    public ProductionOrderResponse getProductionOrderById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));
        return mapToResponse(order, true);
    }

    @Override
    @Transactional(readOnly = true)
    public ProductionOrderAvailabilityResponse checkMaterialAvailability(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        Long sourceWarehouseId = order.getSourceWarehouse().getId();
        int shortageCount = 0;
        int availableCount = 0;
        List<MaterialAvailabilityItemResponse> items = new ArrayList<>();

        for (ProductionOrderItem item : order.getItems()) {
            BigDecimal physicalOnHand = stockAvailabilityService.getOnHand(orgId, item.getMaterial().getId(), sourceWarehouseId);
            BigDecimal reserved = stockAvailabilityService.getReserved(orgId, item.getMaterial().getId(), sourceWarehouseId);
            BigDecimal netAvailable = stockAvailabilityService.getAvailable(orgId, item.getMaterial().getId(), sourceWarehouseId);
            BigDecimal onHand = stockAvailabilityService.getAvailableExcludingReference(
                    orgId, item.getMaterial().getId(), sourceWarehouseId,
                    StockReservationRefType.PRODUCTION_ORDER, order.getId()
            );
            if (onHand == null) {
                onHand = BigDecimal.ZERO;
            }

            BigDecimal required = item.getRequiredQuantity();
            BigDecimal issued = item.getIssuedQuantity() != null ? item.getIssuedQuantity() : BigDecimal.ZERO;
            BigDecimal consumed = item.getConsumedQuantity() != null ? item.getConsumedQuantity() : BigDecimal.ZERO;
            BigDecimal returned = item.getReturnedQuantity() != null ? item.getReturnedQuantity() : BigDecimal.ZERO;
            BigDecimal remaining = item.getRemainingQuantity();
            BigDecimal pending = item.getPendingQuantity();

            BigDecimal shortage = pending.subtract(onHand);
            if (shortage.compareTo(BigDecimal.ZERO) < 0) {
                shortage = BigDecimal.ZERO;
            }

            String status;
            if (pending.compareTo(BigDecimal.ZERO) == 0) {
                status = "AVAILABLE";
                availableCount++;
            } else if (onHand.compareTo(pending) >= 0) {
                status = "AVAILABLE";
                availableCount++;
            } else if (onHand.compareTo(BigDecimal.ZERO) > 0) {
                status = "PARTIALLY_AVAILABLE";
                shortageCount++;
            } else {
                status = "NOT_AVAILABLE";
                shortageCount++;
            }

            items.add(MaterialAvailabilityItemResponse.builder()
                    .materialId(item.getMaterial().getId())
                    .materialCode(item.getMaterial().getItemCode())
                    .materialName(item.getMaterial().getName())
                    .bomQuantity(item.getBomQuantity())
                    .requiredQuantity(required)
                    .issuedQuantity(issued)
                    .consumedQuantity(consumed)
                    .returnedQuantity(returned)
                    .remainingQuantity(remaining)
                    .pendingQuantity(pending)
                    .onHandQuantity(onHand)
                    .physicalOnHandQuantity(physicalOnHand)
                    .reservedQuantity(reserved)
                    .availableQuantity(netAvailable)
                    .shortageQuantity(shortage)
                    .availabilityStatus(status)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .build());
        }

        String overallAvailability = shortageCount == 0 ? "ALL_MATERIALS_AVAILABLE" : "MATERIAL_SHORTAGE";

        return ProductionOrderAvailabilityResponse.builder()
                .productionOrderId(order.getId())
                .orderNumber(order.getOrderNumber())
                .sourceWarehouseId(sourceWarehouseId)
                .sourceWarehouseCode(order.getSourceWarehouse().getWarehouseCode())
                .sourceWarehouseName(order.getSourceWarehouse().getName())
                .overallAvailability(overallAvailability)
                .totalComponents(order.getItems().size())
                .shortageCount(shortageCount)
                .availableCount(availableCount)
                .items(items)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextProductionOrderNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = productionOrderRepository.findMaxOrderNumberByOrganizationId(orgId);
        return String.format("%s%03d", MO_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional
    public ProductionOrderResponse createProductionOrder(Long orgId, CreateProductionOrderRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        Item product = itemRepository.findByIdAndOrganizationId(request.getProductId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + request.getProductId()));

        if (!product.isActive()) {
            throw new IllegalArgumentException("Cannot create production order for inactive product: " + product.getName());
        }

        LocalDate effectiveDate = request.getPlannedStartDate() != null
                ? request.getPlannedStartDate()
                : (request.getOrderDate() != null ? request.getOrderDate() : LocalDate.now());
        Bom activeBom = resolveBomForMo(orgId, product, request.getBomId(), effectiveDate);

        if (activeBom.getItems().isEmpty()) {
            throw new IllegalStateException("Active BOM (" + activeBom.getBomCode() + ") has no component materials defined.");
        }

        if (request.getProductionQuantity() == null || request.getProductionQuantity().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Production quantity must be greater than zero.");
        }

        Warehouse sourceWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getSourceWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Source warehouse not found with id: " + request.getSourceWarehouseId()));
        if (!sourceWarehouse.isActive()) {
            throw new IllegalArgumentException("Source warehouse is inactive: " + sourceWarehouse.getName());
        }

        Warehouse finishedGoodsWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getFinishedGoodsWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Finished goods warehouse not found with id: " + request.getFinishedGoodsWarehouseId()));
        if (!finishedGoodsWarehouse.isActive()) {
            throw new IllegalArgumentException("Finished goods warehouse is inactive: " + finishedGoodsWarehouse.getName());
        }

        if (request.getPlannedStartDate() != null && request.getPlannedEndDate() != null
                && request.getPlannedEndDate().isBefore(request.getPlannedStartDate())) {
            throw new IllegalArgumentException("Planned end date cannot precede planned start date.");
        }

        SalesOrder linkedSo = null;
        SalesOrderItem linkedSoItem = null;
        if (request.getSalesOrderId() != null) {
            linkedSo = salesOrderRepository.findByIdAndOrganizationId(request.getSalesOrderId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + request.getSalesOrderId()));
            if (request.getSalesOrderItemId() != null) {
                Long reqLineId = request.getSalesOrderItemId();
                linkedSoItem = linkedSo.getItems().stream()
                        .filter(li -> li.getId().equals(reqLineId))
                        .findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException("Sales Order line not found with id: " + reqLineId));
            }
        }

        String orderNumber = request.getOrderNumber();
        if (orderNumber == null || orderNumber.trim().isEmpty() || orderNumber.startsWith("MO-...")) {
            orderNumber = getNextProductionOrderNumber(orgId);
        } else {
            orderNumber = orderNumber.trim();
            if (productionOrderRepository.existsByOrganizationIdAndOrderNumber(orgId, orderNumber)) {
                throw new IllegalArgumentException("Production order number already exists: " + orderNumber);
            }
        }

        ProductionOrderStatus targetStatus = request.isReleaseImmediately()
                ? ProductionOrderStatus.RELEASED
                : ProductionOrderStatus.DRAFT;

        ProductionOrder order = ProductionOrder.builder()
                .organization(org)
                .orderNumber(orderNumber)
                .orderDate(request.getOrderDate())
                .product(product)
                .bom(activeBom)
                .bomCodeSnapshot(activeBom.getBomCode())
                .bomRevisionSnapshot(activeBom.getRevision())
                .bomOutputQuantitySnapshot(activeBom.getOutputQuantity())
                .expectedYieldPercentSnapshot(activeBom.getExpectedYieldPercent() != null
                        ? activeBom.getExpectedYieldPercent()
                        : new BigDecimal("100.00"))
                .productionQuantity(request.getProductionQuantity())
                .unitOfMeasure(product.getUnitOfMeasure())
                .plannedStartDate(request.getPlannedStartDate())
                .plannedEndDate(request.getPlannedEndDate())
                .sourceWarehouse(sourceWarehouse)
                .finishedGoodsWarehouse(finishedGoodsWarehouse)
                .salesOrder(linkedSo)
                .salesOrderItem(linkedSoItem)
                .status(targetStatus)
                .notes(request.getNotes() != null ? request.getNotes().trim() : null)
                .items(new ArrayList<>())
                .operations(new ArrayList<>())
                .build();

        attachCalculatedRequirements(order, activeBom, request.getProductionQuantity());
        attachRoutingSnapshot(orgId, order, product);
        productionJobCostingService.snapshotPlannedCosts(order);

        ProductionOrder saved = productionOrderRepository.save(order);
        if (saved.getStatus() == ProductionOrderStatus.RELEASED) {
            stockReservationService.reserveForProductionOrder(saved);
        }
        log.info("Created Production Order {} with status {} for org {}", saved.getOrderNumber(), saved.getStatus(), orgId);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public ProductionOrderResponse createLinkedMtoProductionOrder(
            Long orgId,
            Long salesOrderId,
            Long salesOrderItemId,
            CreateMtoProductionOrderRequest request
    ) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        SalesOrder so = salesOrderRepository.findByIdAndOrganizationId(salesOrderId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + salesOrderId));
        if (so.getStatus() != SalesOrderStatus.CONFIRMED && so.getStatus() != SalesOrderStatus.PARTIALLY_DISPATCHED) {
            throw new IllegalStateException("Production orders can only be spawned from confirmed sales orders.");
        }
        SalesOrderItem line = so.getItems().stream()
                .filter(it -> it.getId().equals(salesOrderItemId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order line not found with id: " + salesOrderItemId));

        BigDecimal dispatched = line.getDispatchedQuantity() != null ? line.getDispatchedQuantity() : BigDecimal.ZERO;
        BigDecimal netPending = line.getOrderedQuantity().subtract(dispatched).max(BigDecimal.ZERO);
        BigDecimal qty = (request != null && request.productionQuantity() != null)
                ? request.productionQuantity()
                : netPending;
        if (qty.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Production quantity must be greater than zero.");
        }

        Long fgWhId = (request != null && request.finishedGoodsWarehouseId() != null)
                ? request.finishedGoodsWarehouseId()
                : so.getDispatchWarehouse().getId();
        Long srcWhId = (request != null && request.sourceWarehouseId() != null)
                ? request.sourceWarehouseId()
                : so.getDispatchWarehouse().getId();

        CreateProductionOrderRequest createReq = CreateProductionOrderRequest.builder()
                .orderDate(LocalDate.now())
                .productId(line.getItem().getId())
                .productionQuantity(qty)
                .plannedStartDate(request != null ? request.plannedStartDate() : LocalDate.now())
                .plannedEndDate(request != null && request.plannedEndDate() != null
                        ? request.plannedEndDate()
                        : so.getExpectedDeliveryDate())
                .sourceWarehouseId(srcWhId)
                .finishedGoodsWarehouseId(fgWhId)
                .notes(request != null && request.notes() != null && !request.notes().isBlank()
                        ? request.notes()
                        : ("MTO for " + so.getOrderNumber() + " · " + so.getCustomer().getName()))
                .releaseImmediately(request != null && Boolean.TRUE.equals(request.releaseImmediately()))
                .salesOrderId(so.getId())
                .salesOrderItemId(line.getId())
                .build();

        return createProductionOrder(orgId, createReq);
    }

    @Override
    @Transactional
    public ProductionOrderResponse updateProductionOrder(Long orgId, Long id, UpdateProductionOrderRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        if (order.getStatus() != ProductionOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft production orders can be edited. Released or cancelled orders cannot be modified.");
        }

        Item product = itemRepository.findByIdAndOrganizationId(request.getProductId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + request.getProductId()));

        if (!product.isActive()) {
            throw new IllegalArgumentException("Cannot update production order with inactive product: " + product.getName());
        }

        LocalDate effectiveDate = request.getPlannedStartDate() != null
                ? request.getPlannedStartDate()
                : (request.getOrderDate() != null ? request.getOrderDate() : LocalDate.now());
        Bom activeBom = resolveBomForMo(orgId, product, request.getBomId(), effectiveDate);

        if (request.getProductionQuantity() == null || request.getProductionQuantity().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Production quantity must be greater than zero.");
        }

        Warehouse sourceWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getSourceWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Source warehouse not found with id: " + request.getSourceWarehouseId()));
        if (!sourceWarehouse.isActive()) {
            throw new IllegalArgumentException("Source warehouse is inactive: " + sourceWarehouse.getName());
        }

        Warehouse finishedGoodsWarehouse = warehouseRepository.findByIdAndOrganizationId(request.getFinishedGoodsWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Finished goods warehouse not found with id: " + request.getFinishedGoodsWarehouseId()));
        if (!finishedGoodsWarehouse.isActive()) {
            throw new IllegalArgumentException("Finished goods warehouse is inactive: " + finishedGoodsWarehouse.getName());
        }

        if (request.getPlannedStartDate() != null && request.getPlannedEndDate() != null
                && request.getPlannedEndDate().isBefore(request.getPlannedStartDate())) {
            throw new IllegalArgumentException("Planned end date cannot precede planned start date.");
        }

        order.setOrderDate(request.getOrderDate());
        order.setProduct(product);
        order.setBom(activeBom);
        order.setBomCodeSnapshot(activeBom.getBomCode());
        order.setBomRevisionSnapshot(activeBom.getRevision());
        order.setBomOutputQuantitySnapshot(activeBom.getOutputQuantity());
        order.setExpectedYieldPercentSnapshot(activeBom.getExpectedYieldPercent() != null
                ? activeBom.getExpectedYieldPercent()
                : new BigDecimal("100.00"));
        order.setProductionQuantity(request.getProductionQuantity());
        order.setUnitOfMeasure(product.getUnitOfMeasure());
        order.setPlannedStartDate(request.getPlannedStartDate());
        order.setPlannedEndDate(request.getPlannedEndDate());
        order.setSourceWarehouse(sourceWarehouse);
        order.setFinishedGoodsWarehouse(finishedGoodsWarehouse);
        order.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);

        if (request.isReleaseImmediately()) {
            order.setStatus(ProductionOrderStatus.RELEASED);
        }

        order.getItems().clear();
        attachCalculatedRequirements(order, activeBom, request.getProductionQuantity());
        if (order.getOperations() == null) {
            order.setOperations(new ArrayList<>());
        } else {
            order.getOperations().clear();
        }
        attachRoutingSnapshot(orgId, order, product);
        productionJobCostingService.snapshotPlannedCosts(order);

        ProductionOrder saved = productionOrderRepository.save(order);
        if (saved.getStatus() == ProductionOrderStatus.RELEASED) {
            stockReservationService.reserveForProductionOrder(saved);
        }
        log.info("Updated Production Order {} for org {}", saved.getOrderNumber(), orgId);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public ProductionOrderResponse releaseProductionOrder(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        if (order.getStatus() == ProductionOrderStatus.RELEASED) {
            return mapToResponse(order, true);
        }

        if (order.getStatus() == ProductionOrderStatus.CANCELLED) {
            throw new IllegalStateException("Cancelled production orders cannot be released.");
        }

        // Lock snapshot
        if (order.getBom() != null) {
            order.setBomCodeSnapshot(order.getBom().getBomCode());
            order.setBomOutputQuantitySnapshot(order.getBom().getOutputQuantity());
        }

        ProductionOrderStatus prevStatus = order.getStatus();
        order.setStatus(ProductionOrderStatus.RELEASED);
        productionJobCostingService.snapshotPlannedCosts(order);
        ProductionOrder saved = productionOrderRepository.save(order);
        stockReservationService.reserveForProductionOrder(saved);
        auditLogService.record(orgId, "MANUFACTURING", "PRODUCTION_ORDER", saved.getId(), saved.getOrderNumber(),
                "RELEASE", "Released Production Order " + saved.getOrderNumber(),
                Map.of("status", prevStatus.name()), Map.of("status", saved.getStatus().name()));
        log.info("Released Production Order {} for org {}", saved.getOrderNumber(), orgId);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public ProductionOrderResponse cancelProductionOrder(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        if (order.getStatus() == ProductionOrderStatus.CANCELLED) {
            return mapToResponse(order, true);
        }

        if (order.getStatus() == ProductionOrderStatus.IN_PROGRESS
                || order.getStatus() == ProductionOrderStatus.COMPLETED
                || order.getStatus() == ProductionOrderStatus.CLOSED
                || materialIssueRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, MaterialIssueStatus.POSTED)
                || materialConsumptionRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, MaterialConsumptionStatus.POSTED)
                || materialReturnRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, MaterialReturnStatus.POSTED)
                || productionReceiptRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, ProductionReceiptStatus.POSTED)) {
            throw new IllegalStateException("Production order with posted material or receipt transactions, or in completed/closed status cannot be cancelled.");
        }

        ProductionOrderStatus prevStatus = order.getStatus();
        order.setStatus(ProductionOrderStatus.CANCELLED);
        ProductionOrder saved = productionOrderRepository.save(order);
        stockReservationService.releaseReservations(orgId, StockReservationRefType.PRODUCTION_ORDER, saved.getId());
        auditLogService.record(orgId, "MANUFACTURING", "PRODUCTION_ORDER", saved.getId(), saved.getOrderNumber(),
                "CANCEL", "Cancelled Production Order " + saved.getOrderNumber(),
                Map.of("status", prevStatus.name()), Map.of("status", saved.getStatus().name()));
        log.info("Cancelled Production Order {} for org {}", saved.getOrderNumber(), orgId);
        return mapToResponse(saved, true);
    }

    @Override
    @Transactional
    public void deleteDraftProductionOrder(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        if (order.getStatus() != ProductionOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft production orders can be deleted. Released or cancelled orders must be preserved for audit history.");
        }

        auditLogService.record(orgId, "MANUFACTURING", "PRODUCTION_ORDER", order.getId(), order.getOrderNumber(),
                "DELETE", "Deleted draft Production Order " + order.getOrderNumber(),
                Map.of("status", order.getStatus().name()), null);
        productionOrderRepository.delete(order);
        log.info("Deleted draft Production Order {} for org {}", order.getOrderNumber(), orgId);
    }

    @Override
    @Transactional(readOnly = true)
    public MaterialRequirementPreviewResponse previewRequirements(Long orgId, Long productId, BigDecimal productionQuantity) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Item product = itemRepository.findByIdAndOrganizationId(productId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id: " + productId));

        Bom activeBom = Optional.ofNullable(bomService.resolveEffectiveBomEntity(orgId, product.getId(), LocalDate.now()))
                .orElseThrow(() -> new IllegalStateException("Product (" + product.getName()
                        + ") does not have an active Bill of Materials."));

        BigDecimal prodQty = productionQuantity != null && productionQuantity.compareTo(BigDecimal.ZERO) > 0
                ? productionQuantity
                : BigDecimal.ONE;

        BigDecimal bomOutputQty = activeBom.getOutputQuantity() != null && activeBom.getOutputQuantity().compareTo(BigDecimal.ZERO) > 0
                ? activeBom.getOutputQuantity()
                : BigDecimal.ONE;

        // Multi-level: explode nested active BOMs into leaf materials
        Map<Long, ExplodedMaterial> exploded = explodeBomToLeaves(
                orgId, activeBom, prodQty, null, new java.util.HashMap<>(), new java.util.HashSet<>());

        List<ProductionOrderItemResponse> items = exploded.values().stream()
                .map(leaf -> {
                    BigDecimal bomQty = prodQty.compareTo(BigDecimal.ZERO) > 0
                            ? leaf.requiredQuantity()
                                    .multiply(bomOutputQty)
                                    .divide(prodQty, 6, RoundingMode.HALF_UP)
                                    .setScale(4, RoundingMode.HALF_UP)
                            : leaf.requiredQuantity();
                    return ProductionOrderItemResponse.builder()
                            .materialId(leaf.material().getId())
                            .materialCode(leaf.material().getItemCode())
                            .materialName(leaf.material().getName())
                            .bomQuantity(bomQty)
                            .requiredQuantity(leaf.requiredQuantity())
                            .unitOfMeasure(leaf.unitOfMeasure())
                            .build();
                })
                .collect(Collectors.toList());

        return MaterialRequirementPreviewResponse.builder()
                .bomId(activeBom.getId())
                .bomCode(activeBom.getBomCode())
                .bomOutputQuantity(bomOutputQty)
                .productionQuantity(prodQty)
                .unitOfMeasure(product.getUnitOfMeasure())
                .items(items)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<MaterialTransactionResponse> getMaterialTransactions(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        List<MaterialTransactionResponse> transactions = new ArrayList<>();

        List<MaterialIssue> issues = materialIssueRepository
                .findByOrganizationIdAndProductionOrderIdOrderByCreatedAtDesc(orgId, id);
        for (MaterialIssue mi : issues) {
            BigDecimal totalQty = mi.getItems().stream()
                    .map(it -> it.getIssueQuantity() != null ? it.getIssueQuantity() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            transactions.add(MaterialTransactionResponse.builder()
                    .id(mi.getId())
                    .transactionType("MATERIAL_ISSUE")
                    .transactionTypeLabel("Material Issue")
                    .referenceNumber(mi.getIssueNumber())
                    .transactionDate(mi.getIssueDate())
                    .status(mi.getStatus().name())
                    .totalItems(mi.getItems().size())
                    .totalQuantity(totalQty)
                    .notes(mi.getNotes())
                    .createdAt(mi.getCreatedAt())
                    .build());
        }

        List<MaterialConsumption> consumptions = materialConsumptionRepository
                .findByOrganizationIdAndProductionOrderIdOrderByCreatedAtDesc(orgId, id);
        for (MaterialConsumption mc : consumptions) {
            BigDecimal totalQty = mc.getItems().stream()
                    .map(it -> it.getConsumedQuantity() != null ? it.getConsumedQuantity() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            transactions.add(MaterialTransactionResponse.builder()
                    .id(mc.getId())
                    .transactionType("MATERIAL_CONSUMPTION")
                    .transactionTypeLabel("Material Consumption")
                    .referenceNumber(mc.getConsumptionNumber())
                    .transactionDate(mc.getConsumptionDate())
                    .status(mc.getStatus().name())
                    .totalItems(mc.getItems().size())
                    .totalQuantity(totalQty)
                    .notes(mc.getNotes())
                    .createdAt(mc.getCreatedAt())
                    .build());
        }

        List<MaterialReturn> returns = materialReturnRepository
                .findByOrganizationIdAndProductionOrderIdOrderByCreatedAtDesc(orgId, id);
        for (MaterialReturn mr : returns) {
            BigDecimal totalQty = mr.getItems().stream()
                    .map(it -> it.getReturnQuantity() != null ? it.getReturnQuantity() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            transactions.add(MaterialTransactionResponse.builder()
                    .id(mr.getId())
                    .transactionType("MATERIAL_RETURN")
                    .transactionTypeLabel("Material Return")
                    .referenceNumber(mr.getReturnNumber())
                    .transactionDate(mr.getReturnDate())
                    .status(mr.getStatus().name())
                    .totalItems(mr.getItems().size())
                    .totalQuantity(totalQty)
                    .notes(mr.getNotes())
                    .createdAt(mr.getCreatedAt())
                    .build());
        }

        // Sort descending by createdAt, secondary by transactionDate
        transactions.sort(Comparator.comparing(
                MaterialTransactionResponse::getCreatedAt,
                Comparator.nullsLast(Comparator.reverseOrder())
        ));

        return transactions;
    }

    @Override
    @Transactional
    public ProductionOrderResponse completeProductionOrder(Long orgId, Long id, String userEmail) {
        return completeProductionOrder(orgId, id, null, userEmail);
    }

    @Override
    @Transactional
    public ProductionOrderResponse completeProductionOrder(
            Long orgId,
            Long id,
            CompleteProductionOrderRequest request,
            String userEmail
    ) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        if (order.getStatus() != ProductionOrderStatus.IN_PROGRESS) {
            throw new IllegalStateException("Production order can only be completed from In Progress status. Current status: " + order.getStatus());
        }

        boolean shortClose = request != null && Boolean.TRUE.equals(request.shortClose());
        boolean overrideOps = request != null && (Boolean.TRUE.equals(request.overrideIncompleteOperations()) || shortClose);

        // 1. Validate all routing operations completed unless explicitly overridden/short-closed
        long pendingOps = order.getOperations() != null
                ? order.getOperations().stream()
                        .filter(op -> op.getStatus() != ProductionOrderOperationStatus.COMPLETED)
                        .count()
                : 0L;
        if (pendingOps > 0 && !overrideOps) {
            throw new IllegalStateException("Cannot complete production: " + pendingOps
                    + " routing operation(s) are still pending. Complete all operations or short-close.");
        }

        // 2. Validate planned quantity received or handle short-close with scrap recording
        BigDecimal pending = order.getPendingProductionQuantity();
        if (pending.compareTo(BigDecimal.ZERO) > 0) {
            if (!shortClose) {
                throw new IllegalStateException(String.format(
                        "Cannot complete production: entire planned quantity must be received first. Planned: %s %s, Received: %s %s, Pending: %s %s.",
                        order.getProductionQuantity().stripTrailingZeros().toPlainString(), order.getUnitOfMeasure(),
                        order.getReceivedQuantity().stripTrailingZeros().toPlainString(), order.getUnitOfMeasure(),
                        pending.stripTrailingZeros().toPlainString(), order.getUnitOfMeasure()
                ));
            }
            BigDecimal scrapQty = request.scrapQuantity();
            String scrapReason = request.scrapReason();
            if (scrapQty == null || scrapQty.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Scrap quantity greater than zero is required to short-close a production order.");
            }
            if (scrapReason == null || scrapReason.isBlank()) {
                throw new IllegalArgumentException("Scrap reason is required to short-close a production order.");
            }
            if (order.getReceivedQuantity().add(scrapQty).compareTo(order.getProductionQuantity()) > 0) {
                throw new IllegalArgumentException("Received quantity plus scrap quantity cannot exceed planned production quantity.");
            }
            order.setScrapQuantity(scrapQty.setScale(4, RoundingMode.HALF_UP));
            order.setScrapReason(scrapReason.trim());
            order.setShortClosed(true);
        } else if (request != null && request.scrapQuantity() != null && request.scrapQuantity().compareTo(BigDecimal.ZERO) > 0) {
            order.setScrapQuantity(request.scrapQuantity().setScale(4, RoundingMode.HALF_UP));
            if (request.scrapReason() != null && !request.scrapReason().isBlank()) {
                order.setScrapReason(request.scrapReason().trim());
            }
        }

        // 3. Resolve or delete pending draft issues and receipts before completion
        boolean hasDraftIssues = materialIssueRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(
                orgId, id, MaterialIssueStatus.DRAFT
        );
        boolean hasDraftReceipts = productionReceiptRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(
                orgId, id, ProductionReceiptStatus.DRAFT
        );
        if (hasDraftIssues || hasDraftReceipts) {
            throw new IllegalStateException("Cannot complete production: pending draft material issues and production receipts must be resolved or deleted before completion.");
        }

        order.setStatus(ProductionOrderStatus.COMPLETED);
        order.setCompletedDate(LocalDate.now());
        order.setCompletedBy(userEmail != null ? userEmail : "System");
        ProductionOrder saved = productionJobCostingService.recalculateAndRevalueOrder(order);

        log.info("Production order {} completed (shortClosed={}) for org {} by {}",
                saved.getOrderNumber(), saved.isShortClosed(), orgId, order.getCompletedBy());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public ProductionOrderResponse closeProductionOrder(Long orgId, Long id, CloseProductionOrderRequest request, String userEmail) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        if (order.getStatus() != ProductionOrderStatus.COMPLETED) {
            throw new IllegalStateException("Production order must be Completed before it can be closed. Current status: " + order.getStatus());
        }

        // 1. All planned quantities received (unless explicitly short-closed with scrap recorded)
        if (!order.isShortClosed() && order.getPendingProductionQuantity().compareTo(BigDecimal.ZERO) > 0) {
            throw new IllegalStateException("Cannot close production order: all planned quantities must be received.");
        }

        // 2. All issued materials reconciled: Remaining = Issued - Consumed - Returned == 0
        for (ProductionOrderItem item : order.getItems()) {
            if (item.getRemainingQuantity().compareTo(BigDecimal.ZERO) != 0) {
                throw new IllegalStateException(String.format(
                        "Cannot close production order: all issued materials must be reconciled. Material '%s' has remaining issued quantity: %s %s.",
                        item.getMaterial().getName(),
                        item.getRemainingQuantity().stripTrailingZeros().toPlainString(),
                        item.getUnitOfMeasure()
                ));
            }
        }

        // 3. No pending draft transactions allowed during closure
        boolean hasDraftIssues = materialIssueRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(
                orgId, id, MaterialIssueStatus.DRAFT
        );
        boolean hasDraftConsumptions = materialConsumptionRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(
                orgId, id, MaterialConsumptionStatus.DRAFT
        );
        boolean hasDraftReturns = materialReturnRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(
                orgId, id, MaterialReturnStatus.DRAFT
        );
        boolean hasDraftReceipts = productionReceiptRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(
                orgId, id, ProductionReceiptStatus.DRAFT
        );

        if (hasDraftIssues || hasDraftConsumptions || hasDraftReturns || hasDraftReceipts) {
            throw new IllegalStateException("Cannot close production order: please post or delete all pending draft transactions before closing.");
        }

        // 4. All Finished Goods Inspections for this order must be completed
        if (finishedGoodsInspectionService.hasIncompleteInspections(orgId, id)) {
            long pending = finishedGoodsInspectionService.countIncompleteInspections(orgId, id);
            throw new IllegalStateException(String.format(
                    "Cannot close production order: %d finished goods inspection(s) are still pending or in draft. Complete all quality inspections before closing.",
                    pending));
        }

        ProductionOrderStatus prevStatus = order.getStatus();
        order.setStatus(ProductionOrderStatus.CLOSED);
        order.setClosedDate(LocalDate.now());
        order.setClosedBy(userEmail != null ? userEmail : "System");
        if (request != null && request.getClosureNotes() != null) {
            order.setClosureNotes(request.getClosureNotes().trim());
        }
        ProductionOrder saved = productionOrderRepository.save(order);
        stockReservationService.releaseReservations(orgId, StockReservationRefType.PRODUCTION_ORDER, saved.getId());
        auditLogService.record(orgId, "MANUFACTURING", "PRODUCTION_ORDER", saved.getId(), saved.getOrderNumber(),
                "CLOSE", "Closed Production Order " + saved.getOrderNumber(),
                Map.of("status", prevStatus.name()), Map.of("status", saved.getStatus().name()));

        log.info("Production order {} closed for org {} by {}", saved.getOrderNumber(), orgId, order.getClosedBy());
        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public ProductionOrderClosureValidationResponse getClosureValidation(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        boolean productionCompleted = order.getStatus() == ProductionOrderStatus.COMPLETED || order.getStatus() == ProductionOrderStatus.CLOSED;
        boolean allPlannedQuantitiesReceived = order.getPendingProductionQuantity().compareTo(BigDecimal.ZERO) <= 0;

        int unreconciledCount = 0;
        List<MaterialReconciliationItemResponse> materials = new ArrayList<>();
        for (ProductionOrderItem item : order.getItems()) {
            BigDecimal issued = item.getIssuedQuantity() != null ? item.getIssuedQuantity() : BigDecimal.ZERO;
            BigDecimal consumed = item.getConsumedQuantity() != null ? item.getConsumedQuantity() : BigDecimal.ZERO;
            BigDecimal returned = item.getReturnedQuantity() != null ? item.getReturnedQuantity() : BigDecimal.ZERO;
            BigDecimal remaining = item.getRemainingQuantity();

            boolean isReconciled = remaining.compareTo(BigDecimal.ZERO) == 0;
            if (!isReconciled) {
                unreconciledCount++;
            }

            materials.add(MaterialReconciliationItemResponse.builder()
                    .materialId(item.getMaterial().getId())
                    .materialCode(item.getMaterial().getItemCode())
                    .materialName(item.getMaterial().getName())
                    .issuedQuantity(issued)
                    .consumedQuantity(consumed)
                    .returnedQuantity(returned)
                    .remainingQuantity(remaining)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .reconciled(isReconciled)
                    .build());
        }

        int draftCount = 0;
        if (materialIssueRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, MaterialIssueStatus.DRAFT)) draftCount++;
        if (materialConsumptionRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, MaterialConsumptionStatus.DRAFT)) draftCount++;
        if (materialReturnRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, MaterialReturnStatus.DRAFT)) draftCount++;
        if (productionReceiptRepository.existsByOrganizationIdAndProductionOrderIdAndStatus(orgId, id, ProductionReceiptStatus.DRAFT)) draftCount++;

        boolean allMaterialsReconciled = unreconciledCount == 0;
        boolean noPendingDraftTransactions = draftCount == 0;
        int pendingQualityCount = (int) finishedGoodsInspectionService.countIncompleteInspections(orgId, id);
        boolean allQualityInspectionsCompleted = pendingQualityCount == 0;
        boolean canClose = productionCompleted && allPlannedQuantitiesReceived && allMaterialsReconciled
                && noPendingDraftTransactions && allQualityInspectionsCompleted;

        return ProductionOrderClosureValidationResponse.builder()
                .productionOrderId(order.getId())
                .orderNumber(order.getOrderNumber())
                .status(order.getStatus().name())
                .plannedQuantity(order.getProductionQuantity())
                .receivedQuantity(order.getReceivedQuantity())
                .unitOfMeasure(order.getUnitOfMeasure())
                .productionCompleted(productionCompleted)
                .allPlannedQuantitiesReceived(allPlannedQuantitiesReceived)
                .allMaterialsReconciled(allMaterialsReconciled)
                .noPendingDraftTransactions(noPendingDraftTransactions)
                .allQualityInspectionsCompleted(allQualityInspectionsCompleted)
                .canClose(canClose)
                .unreconciledMaterialsCount(unreconciledCount)
                .pendingDraftTransactionsCount(draftCount)
                .pendingQualityInspectionsCount(pendingQualityCount)
                .materials(materials)
                .build();
    }

    private void attachCalculatedRequirements(ProductionOrder order, Bom bom, BigDecimal productionQuantity) {
        BigDecimal bomOutputQty = bom.getOutputQuantity() != null && bom.getOutputQuantity().compareTo(BigDecimal.ZERO) > 0
                ? bom.getOutputQuantity()
                : BigDecimal.ONE;

        Long orgId = order.getOrganization().getId();
        Long sourceWarehouseId = order.getSourceWarehouse() != null ? order.getSourceWarehouse().getId() : null;
        Map<Long, ExplodedMaterial> exploded = explodeBomToLeaves(
                orgId, bom, productionQuantity, sourceWarehouseId, new java.util.HashMap<>(), new java.util.HashSet<>());

        for (ExplodedMaterial leaf : exploded.values()) {
            BigDecimal bomQty = productionQuantity.compareTo(BigDecimal.ZERO) > 0
                    ? leaf.requiredQuantity()
                            .multiply(bomOutputQty)
                            .divide(productionQuantity, 6, RoundingMode.HALF_UP)
                            .setScale(4, RoundingMode.HALF_UP)
                    : leaf.requiredQuantity();

            ProductionOrderItem orderItem = ProductionOrderItem.builder()
                    .productionOrder(order)
                    .material(leaf.material())
                    .bomQuantity(bomQty)
                    .requiredQuantity(leaf.requiredQuantity())
                    .unitOfMeasure(leaf.unitOfMeasure())
                    .build();

            order.getItems().add(orderItem);
        }
    }

    /**
     * Recursively expands components with ACTIVE BOMs into required materials, applying
     * BOM yield factors and netting stocked sub-assemblies against available inventory.
     */
    private Map<Long, ExplodedMaterial> explodeBomToLeaves(
            Long orgId,
            Bom bom,
            BigDecimal outputNeeded,
            Long sourceWarehouseId,
            Map<Long, BigDecimal> remainingSubAssemblyStock,
            java.util.Set<Long> visitedProducts) {
        Map<Long, ExplodedMaterial> acc = new java.util.LinkedHashMap<>();
        if (bom.getProduct() != null && !visitedProducts.add(bom.getProduct().getId())) {
            throw new IllegalStateException(
                    "Circular BOM reference detected at product " + bom.getProduct().getItemCode());
        }

        BigDecimal bomOut = bom.getOutputQuantity() != null && bom.getOutputQuantity().compareTo(BigDecimal.ZERO) > 0
                ? bom.getOutputQuantity()
                : BigDecimal.ONE;

        BigDecimal yieldPct = bom.getExpectedYieldPercent() != null
                ? bom.getExpectedYieldPercent()
                : new BigDecimal("100.00");
        if (yieldPct.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(
                    "Expected yield percent must be greater than zero for BOM " + bom.getBomCode());
        }
        BigDecimal effectiveOutput = outputNeeded.multiply(new BigDecimal("100"))
                .divide(yieldPct, 8, RoundingMode.HALF_UP);

        for (BomItem bomItem : bom.getItems()) {
            BigDecimal need = effectiveOutput.divide(bomOut, 8, RoundingMode.HALF_UP)
                    .multiply(bomItem.getQuantity())
                    .setScale(4, RoundingMode.HALF_UP);
            Item material = bomItem.getMaterial();
            String uom = bomItem.getUnitOfMeasure() != null
                    ? bomItem.getUnitOfMeasure()
                    : material.getUnitOfMeasure();

            Optional<Bom> childBomOpt = Optional.ofNullable(
                    bomService.resolveEffectiveBomEntity(orgId, material.getId(), LocalDate.now()));

            if (childBomOpt.isPresent()
                    && childBomOpt.get().getItems() != null
                    && !childBomOpt.get().getItems().isEmpty()) {
                Bom childBom = childBomOpt.get();
                BigDecimal toExplode = need;

                // Stocked sub-assemblies consume available stock before exploding net shortfall; phantoms always explode fully.
                if (!childBom.isPhantom()) {
                    BigDecimal available = remainingSubAssemblyStock.computeIfAbsent(
                            material.getId(),
                            id -> sourceWarehouseId != null
                                    ? stockAvailabilityService.getAvailable(orgId, id, sourceWarehouseId)
                                    : stockAvailabilityService.getAvailableAcrossOrg(orgId, id)
                    );
                    BigDecimal fromStock = available.min(need).setScale(4, RoundingMode.HALF_UP);
                    if (fromStock.compareTo(BigDecimal.ZERO) > 0) {
                        remainingSubAssemblyStock.put(material.getId(), available.subtract(fromStock));
                        mergeExploded(acc, new ExplodedMaterial(material, fromStock, uom));
                        toExplode = need.subtract(fromStock).setScale(4, RoundingMode.HALF_UP);
                    }
                }

                if (toExplode.compareTo(BigDecimal.ZERO) > 0) {
                    Map<Long, ExplodedMaterial> childLeaves = explodeBomToLeaves(
                            orgId,
                            childBom,
                            toExplode,
                            sourceWarehouseId,
                            remainingSubAssemblyStock,
                            new java.util.HashSet<>(visitedProducts));
                    for (ExplodedMaterial leaf : childLeaves.values()) {
                        mergeExploded(acc, leaf);
                    }
                }
            } else {
                mergeExploded(acc, new ExplodedMaterial(material, need, uom));
            }
        }
        return acc;
    }

    private void mergeExploded(Map<Long, ExplodedMaterial> acc, ExplodedMaterial leaf) {
        Long id = leaf.material().getId();
        ExplodedMaterial existing = acc.get(id);
        if (existing == null) {
            acc.put(id, leaf);
            return;
        }
        acc.put(id, new ExplodedMaterial(
                existing.material(),
                existing.requiredQuantity().add(leaf.requiredQuantity()).setScale(4, RoundingMode.HALF_UP),
                existing.unitOfMeasure()));
    }

    private record ExplodedMaterial(Item material, BigDecimal requiredQuantity, String unitOfMeasure) {}

    private ProductionOrderResponse mapToResponse(ProductionOrder order) {
        return mapToResponse(order, false);
    }

    private ProductionOrderResponse mapToResponse(ProductionOrder order, boolean calculateAvailability) {
        Long orgId = order.getOrganization().getId();
        Long sourceWarehouseId = order.getSourceWarehouse().getId();
        int shortageCount = 0;
        List<ProductionOrderItemResponse> itemResponses = new ArrayList<>();

        for (ProductionOrderItem it : order.getItems()) {
            BigDecimal onHand = null;
            BigDecimal physicalOnHand = null;
            BigDecimal reserved = null;
            BigDecimal netAvailable = null;
            BigDecimal shortage = null;
            String status = null;

            BigDecimal required = it.getRequiredQuantity();
            BigDecimal issued = it.getIssuedQuantity() != null ? it.getIssuedQuantity() : BigDecimal.ZERO;
            BigDecimal consumed = it.getConsumedQuantity() != null ? it.getConsumedQuantity() : BigDecimal.ZERO;
            BigDecimal returned = it.getReturnedQuantity() != null ? it.getReturnedQuantity() : BigDecimal.ZERO;
            BigDecimal remaining = it.getRemainingQuantity();
            BigDecimal pending = it.getPendingQuantity();

            if (calculateAvailability) {
                physicalOnHand = stockAvailabilityService.getOnHand(orgId, it.getMaterial().getId(), sourceWarehouseId);
                reserved = stockAvailabilityService.getReserved(orgId, it.getMaterial().getId(), sourceWarehouseId);
                netAvailable = stockAvailabilityService.getAvailable(orgId, it.getMaterial().getId(), sourceWarehouseId);
                BigDecimal currentStock = stockAvailabilityService.getAvailableExcludingReference(
                        orgId, it.getMaterial().getId(), sourceWarehouseId,
                        StockReservationRefType.PRODUCTION_ORDER, order.getId()
                );
                onHand = currentStock != null ? currentStock : BigDecimal.ZERO;
                BigDecimal rawShortage = pending.subtract(onHand);
                shortage = rawShortage.compareTo(BigDecimal.ZERO) > 0 ? rawShortage : BigDecimal.ZERO;

                if (pending.compareTo(BigDecimal.ZERO) == 0) {
                    status = "AVAILABLE";
                } else if (onHand.compareTo(pending) >= 0) {
                    status = "AVAILABLE";
                } else if (onHand.compareTo(BigDecimal.ZERO) > 0) {
                    status = "PARTIALLY_AVAILABLE";
                    shortageCount++;
                } else {
                    status = "NOT_AVAILABLE";
                    shortageCount++;
                }
            }

            itemResponses.add(ProductionOrderItemResponse.builder()
                    .id(it.getId())
                    .materialId(it.getMaterial().getId())
                    .materialCode(it.getMaterial().getItemCode())
                    .materialName(it.getMaterial().getName())
                    .bomQuantity(it.getBomQuantity())
                    .requiredQuantity(required)
                    .issuedQuantity(issued)
                    .consumedQuantity(consumed)
                    .returnedQuantity(returned)
                    .remainingQuantity(remaining)
                    .pendingQuantity(pending)
                    .unitOfMeasure(it.getUnitOfMeasure())
                    .onHandQuantity(onHand)
                    .physicalOnHandQuantity(physicalOnHand)
                    .reservedQuantity(reserved)
                    .availableQuantity(netAvailable)
                    .shortageQuantity(shortage)
                    .availabilityStatus(status)
                    .build());
        }

        String overallAvailability = calculateAvailability
                ? (shortageCount == 0 ? "ALL_MATERIALS_AVAILABLE" : "MATERIAL_SHORTAGE")
                : null;

        String bomCode = order.getBomCodeSnapshot() != null
                ? order.getBomCodeSnapshot()
                : (order.getBom() != null ? order.getBom().getBomCode() : null);

        BigDecimal bomOutputQty = order.getBomOutputQuantitySnapshot() != null
                ? order.getBomOutputQuantitySnapshot()
                : (order.getBom() != null ? order.getBom().getOutputQuantity() : BigDecimal.ONE);

        BigDecimal[] quality = finishedGoodsInspectionService.getQualityTotals(orgId, order.getId());

        return ProductionOrderResponse.builder()
                .id(order.getId())
                .orderNumber(order.getOrderNumber())
                .orderDate(order.getOrderDate())
                .productId(order.getProduct().getId())
                .productCode(order.getProduct().getItemCode())
                .productName(order.getProduct().getName())
                .bomId(order.getBom() != null ? order.getBom().getId() : null)
                .bomCode(bomCode)
                .bomRevision(order.getBomRevisionSnapshot() != null
                        ? order.getBomRevisionSnapshot()
                        : (order.getBom() != null ? order.getBom().getRevision() : null))
                .bomOutputQuantity(bomOutputQty)
                .productionQuantity(order.getProductionQuantity())
                .expectedYieldPercent(yieldPercent(order))
                .expectedOutputQuantity(expectedOutput(order))
                .actualYieldPercent(actualYield(order))
                .receivedQuantity(order.getReceivedQuantity())
                .pendingProductionQuantity(order.getPendingProductionQuantity())
                .productionProgress(order.getProductionProgress())
                .qualityPendingQuantity(quality[0])
                .qualityAcceptedQuantity(quality[1])
                .qualityRejectedQuantity(quality[2])
                .unitOfMeasure(order.getUnitOfMeasure())
                .plannedStartDate(order.getPlannedStartDate())
                .plannedEndDate(order.getPlannedEndDate())
                .sourceWarehouseId(order.getSourceWarehouse().getId())
                .sourceWarehouseCode(order.getSourceWarehouse().getWarehouseCode())
                .sourceWarehouseName(order.getSourceWarehouse().getName())
                .finishedGoodsWarehouseId(order.getFinishedGoodsWarehouse().getId())
                .finishedGoodsWarehouseCode(order.getFinishedGoodsWarehouse().getWarehouseCode())
                .finishedGoodsWarehouseName(order.getFinishedGoodsWarehouse().getName())
                .status(order.getStatus())
                .notes(order.getNotes())
                .salesOrderId(order.getSalesOrder() != null ? order.getSalesOrder().getId() : null)
                .salesOrderNumber(order.getSalesOrder() != null ? order.getSalesOrder().getOrderNumber() : null)
                .salesOrderItemId(order.getSalesOrderItem() != null ? order.getSalesOrderItem().getId() : null)
                .completedDate(order.getCompletedDate())
                .completedBy(order.getCompletedBy())
                .closedDate(order.getClosedDate())
                .closedBy(order.getClosedBy())
                .closureNotes(order.getClosureNotes())
                .plannedMaterialCost(order.getPlannedMaterialCost())
                .actualMaterialCost(order.getActualMaterialCost())
                .plannedLaborCost(order.getPlannedLaborCost())
                .actualLaborCost(order.getActualLaborCost())
                .overheadCost(order.getOverheadCost())
                .totalActualCost(order.getTotalActualCost())
                .unitManufacturedCost(order.getUnitManufacturedCost())
                .scrapQuantity(order.getScrapQuantity())
                .scrapReason(order.getScrapReason())
                .shortClosed(order.isShortClosed())
                .totalComponents(order.getItems().size())
                .overallAvailability(overallAvailability)
                .shortageCount(calculateAvailability ? shortageCount : 0)
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .items(itemResponses)
                .operations(mapOperations(order))
                .build();
    }

    private Bom resolveBomForMo(Long orgId, Item product, Long requestedBomId, LocalDate effectiveDate) {
        if (requestedBomId != null) {
            Bom chosen = bomRepository.findByIdAndOrganizationId(requestedBomId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("BOM not found with id: " + requestedBomId));
            if (!chosen.getProduct().getId().equals(product.getId())) {
                throw new IllegalArgumentException("Selected BOM does not belong to product: " + product.getName());
            }
            if (chosen.getStatus() != BomStatus.ACTIVE) {
                throw new IllegalStateException("Selected BOM (" + chosen.getBomCode() + ") must be ACTIVE.");
            }
            return chosen;
        }
        return Optional.ofNullable(bomService.resolveEffectiveBomEntity(orgId, product.getId(), effectiveDate))
                .orElseThrow(() -> new IllegalStateException("Product (" + product.getName()
                        + ") does not have an active Bill of Materials. Only products with an active BOM can be manufactured."));
    }

    private static BigDecimal yieldPercent(ProductionOrder order) {
        return order.getExpectedYieldPercentSnapshot() != null
                ? order.getExpectedYieldPercentSnapshot()
                : new BigDecimal("100.00");
    }

    private static BigDecimal expectedOutput(ProductionOrder order) {
        BigDecimal qty = order.getProductionQuantity() != null ? order.getProductionQuantity() : BigDecimal.ZERO;
        return qty.multiply(yieldPercent(order))
                .divide(new BigDecimal("100"), 4, RoundingMode.HALF_UP);
    }

    private static BigDecimal actualYield(ProductionOrder order) {
        BigDecimal planned = order.getProductionQuantity() != null ? order.getProductionQuantity() : BigDecimal.ZERO;
        if (planned.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal received = order.getReceivedQuantity() != null ? order.getReceivedQuantity() : BigDecimal.ZERO;
        return received.multiply(new BigDecimal("100")).divide(planned, 2, RoundingMode.HALF_UP);
    }

    private List<ProductionOrderOperationResponse> mapOperations(ProductionOrder order) {
        if (order.getOperations() == null || order.getOperations().isEmpty()) {
            return List.of();
        }
        Map<Long, IpqcDisposition> latestIpqcByOp = order.getId() != null
                ? inProcessInspectionRepository.findByProductionOrderIdOrderByIdAsc(order.getId()).stream()
                        .filter(i -> i.getOperation() != null)
                        .collect(Collectors.toMap(
                                i -> i.getOperation().getId(),
                                InProcessInspection::getDisposition,
                                (prev, next) -> next
                        ))
                : Map.of();
        return order.getOperations().stream()
                .sorted(Comparator.comparingInt(ProductionOrderOperation::getSequenceNo))
                .map(op -> new ProductionOrderOperationResponse(
                        op.getId(),
                        op.getSequenceNo(),
                        op.getOperationName(),
                        op.getWorkCenterCode(),
                        op.getWorkCenterName(),
                        op.getStandardMinutes(),
                        op.getStatus(),
                        op.isEnforceSequence(),
                        op.isIpqcRequired(),
                        op.getId() != null ? latestIpqcByOp.get(op.getId()) : null,
                        op.getStartedAt(),
                        op.getPausedAt(),
                        op.getAccumulatedMinutes(),
                        op.getSetupMinutes(),
                        op.getActualMinutes(),
                        op.getScrapQty(),
                        op.getOperatorId(),
                        op.getOperatorName(),
                        op.getCompletedAt(),
                        op.getCompletedBy(),
                        op.getScheduledStartAt(),
                        op.getScheduledEndAt()
                ))
                .toList();
    }

    private void attachRoutingSnapshot(Long orgId, ProductionOrder order, Item product) {
        Optional<Routing> routing = routingRepository.findByOrganizationIdAndProductIdAndStatus(
                orgId, product.getId(), RoutingStatus.ACTIVE);
        if (routing.isEmpty()) {
            return;
        }
        boolean routingSeq = routing.get().isEnforceSequence();
        BigDecimal qty = order.getProductionQuantity() != null ? order.getProductionQuantity() : BigDecimal.ONE;
        for (RoutingOperation ro : routing.get().getOperations()) {
            BigDecimal std = ro.getStandardMinutes() != null ? ro.getStandardMinutes() : BigDecimal.ZERO;
            BigDecimal scaled = std.multiply(qty).setScale(2, RoundingMode.HALF_UP);
            ProductionOrderOperation op = ProductionOrderOperation.builder()
                    .productionOrder(order)
                    .sequenceNo(ro.getSequenceNo())
                    .operationName(ro.getOperationName())
                    .workCenterCode(ro.getWorkCenter().getCode())
                    .workCenterName(ro.getWorkCenter().getName())
                    .standardMinutes(scaled)
                    .status(ProductionOrderOperationStatus.PENDING)
                    .enforceSequence(routingSeq)
                    .ipqcRequired(ro.isIpqcRequired())
                    .build();
            order.getOperations().add(op);
        }
    }

    @Override
    @Transactional
    public ProductionOrderResponse startOperation(
            Long orgId, Long orderId, Long operationId, StartOperationRequest request, String userEmail) {
        ProductionOrder order = requireExecutableOrderForOps(orgId, orderId);
        ProductionOrderOperation op = findOperation(orgId, orderId, operationId);
        if (op.getStatus() == ProductionOrderOperationStatus.COMPLETED) {
            throw new IllegalStateException("Operation " + op.getOperationName() + " is already completed.");
        }
        if (op.getStatus() == ProductionOrderOperationStatus.IN_PROGRESS) {
            return mapToResponse(order, true);
        }
        assertSequenceGateSatisfied(orgId, order, op, "start");

        op.setStatus(ProductionOrderOperationStatus.IN_PROGRESS);
        op.setPausedAt(null);
        op.setStartedAt(java.time.LocalDateTime.now());
        if (request != null) {
            assignOperator(orgId, op, request.operatorId(), request.operatorName(), userEmail);
        } else if (op.getOperatorName() == null) {
            op.setOperatorName(userEmail);
        }
        productionOrderOperationRepository.save(op);
        log.info("Started operation #{} {} on MO {} by {}", op.getSequenceNo(), op.getOperationName(), order.getOrderNumber(), userEmail);
        return mapToResponse(order, true);
    }

    @Override
    @Transactional
    public ProductionOrderResponse pauseOperation(
            Long orgId, Long orderId, Long operationId, String userEmail) {
        ProductionOrder order = requireExecutableOrderForOps(orgId, orderId);
        ProductionOrderOperation op = findOperation(orgId, orderId, operationId);
        if (op.getStatus() != ProductionOrderOperationStatus.IN_PROGRESS) {
            throw new IllegalStateException("Only IN_PROGRESS operations can be paused.");
        }
        java.time.LocalDateTime now = java.time.LocalDateTime.now();
        BigDecimal elapsed = elapsedMinutes(op.getStartedAt(), now);
        BigDecimal prevAcc = op.getAccumulatedMinutes() != null ? op.getAccumulatedMinutes() : BigDecimal.ZERO;
        op.setAccumulatedMinutes(prevAcc.add(elapsed).setScale(2, RoundingMode.HALF_UP));
        op.setStartedAt(null);
        op.setPausedAt(now);
        op.setStatus(ProductionOrderOperationStatus.PAUSED);
        productionOrderOperationRepository.save(op);
        log.info("Paused operation #{} {} on MO {} (accumulated {} min)",
                op.getSequenceNo(), op.getOperationName(), order.getOrderNumber(), op.getAccumulatedMinutes());
        return mapToResponse(order, true);
    }

    @Override
    @Transactional
    public ProductionOrderResponse completeOperation(
            Long orgId, Long orderId, Long operationId, String userEmail) {
        return completeOperation(orgId, orderId, operationId, null, userEmail);
    }

    @Override
    @Transactional
    public ProductionOrderResponse completeOperation(
            Long orgId, Long orderId, Long operationId, CompleteOperationRequest request, String userEmail) {
        ProductionOrder order = requireExecutableOrderForOps(orgId, orderId);
        ProductionOrderOperation op = findOperation(orgId, orderId, operationId);
        if (op.getStatus() == ProductionOrderOperationStatus.COMPLETED) {
            return mapToResponse(order, true);
        }
        assertSequenceGateSatisfied(orgId, order, op, "complete");
        assertIpqcSatisfiedIfRequired(op);

        java.time.LocalDateTime now = java.time.LocalDateTime.now();
        BigDecimal acc = op.getAccumulatedMinutes() != null ? op.getAccumulatedMinutes() : BigDecimal.ZERO;
        if (op.getStatus() == ProductionOrderOperationStatus.IN_PROGRESS && op.getStartedAt() != null) {
            acc = acc.add(elapsedMinutes(op.getStartedAt(), now)).setScale(2, RoundingMode.HALF_UP);
        }
        op.setAccumulatedMinutes(acc);

        BigDecimal setupMins = request != null && request.setupMinutes() != null
                ? nonNegativeScaled(request.setupMinutes(), 2, "Setup minutes")
                : (op.getSetupMinutes() != null ? op.getSetupMinutes() : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));

        BigDecimal actualMins;
        if (request != null && request.actualMinutes() != null) {
            actualMins = nonNegativeScaled(request.actualMinutes(), 2, "Actual minutes");
        } else if (op.getStatus() == ProductionOrderOperationStatus.IN_PROGRESS
                || op.getStatus() == ProductionOrderOperationStatus.PAUSED
                || acc.compareTo(BigDecimal.ZERO) > 0) {
            actualMins = acc;
        } else {
            actualMins = op.getStandardMinutes() != null
                    ? op.getStandardMinutes().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal scrapQty = request != null && request.scrapQty() != null
                ? nonNegativeScaled(request.scrapQty(), 4, "Scrap quantity")
                : BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);

        if (request != null) {
            assignOperator(orgId, op, request.operatorId(), request.operatorName(), userEmail);
        } else if (op.getOperatorName() == null) {
            op.setOperatorName(userEmail);
        }

        op.setSetupMinutes(setupMins);
        op.setActualMinutes(actualMins);
        op.setScrapQty(scrapQty);
        op.setStartedAt(null);
        op.setPausedAt(null);
        op.setStatus(ProductionOrderOperationStatus.COMPLETED);
        op.setCompletedAt(now);
        op.setCompletedBy(userEmail);
        productionOrderOperationRepository.save(op);

        ProductionOrder refreshed = productionJobCostingService.recalculateAndRevalueOrder(order);
        log.info("Completed operation {} on MO {} (setup={}m, actual={}m, scrap={}) by {}",
                op.getOperationName(), order.getOrderNumber(), setupMins, actualMins, scrapQty, userEmail);
        return mapToResponse(refreshed, true);
    }

    private ProductionOrder requireExecutableOrderForOps(Long orgId, Long orderId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(orderId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + orderId));
        if (order.getStatus() == ProductionOrderStatus.DRAFT
                || order.getStatus() == ProductionOrderStatus.CANCELLED
                || order.getStatus() == ProductionOrderStatus.CLOSED) {
            throw new IllegalStateException("Operations can only be executed on released or in-progress orders.");
        }
        return order;
    }

    private ProductionOrderOperation findOperation(Long orgId, Long orderId, Long operationId) {
        ProductionOrderOperation op = productionOrderOperationRepository
                .findByIdAndProductionOrder_Organization_Id(operationId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Operation not found with id: " + operationId));
        if (!op.getProductionOrder().getId().equals(orderId)) {
            throw new IllegalArgumentException("Operation does not belong to this production order.");
        }
        return op;
    }

    private void assertSequenceGateSatisfied(
            Long orgId, ProductionOrder order, ProductionOrderOperation current, String action) {
        boolean orgEnforced = orgConfigRepository.findByOrganizationId(orgId)
                .map(cfg -> cfg.getFlowPolicies() != null && cfg.getFlowPolicies().isEnforceOperationSequence())
                .orElse(false);
        if (!current.isEnforceSequence() && !orgEnforced) {
            return;
        }
        for (ProductionOrderOperation other : order.getOperations()) {
            if (other.getSequenceNo() < current.getSequenceNo()
                    && other.getStatus() != ProductionOrderOperationStatus.COMPLETED) {
                throw new IllegalStateException(
                        "Cannot " + action + " operation #" + current.getSequenceNo()
                                + " (" + current.getOperationName() + ") before prior operation #"
                                + other.getSequenceNo() + " (" + other.getOperationName() + ") is completed.");
            }
        }
    }

    private void assertIpqcSatisfiedIfRequired(ProductionOrderOperation op) {
        if (!op.isIpqcRequired()) {
            return;
        }
        List<InProcessInspection> records = inProcessInspectionRepository.findByOperationIdOrderByIdDesc(op.getId());
        if (records.isEmpty()) {
            throw new IllegalStateException(
                    "In-Process QC (IPQC) checkpoint is mandatory before completing operation #"
                            + op.getSequenceNo() + " (" + op.getOperationName() + "). Record an IPQC check first.");
        }
        IpqcDisposition latest = records.get(0).getDisposition();
        if (latest == IpqcDisposition.PENDING || latest == IpqcDisposition.FAILED) {
            throw new IllegalStateException(
                    "Cannot complete operation #" + op.getSequenceNo() + " (" + op.getOperationName()
                            + ") while latest IPQC disposition is " + latest
                            + ". Pass inspection, mark REWORK, or raise an NCR first.");
        }
    }

    private void assignOperator(
            Long orgId, ProductionOrderOperation op, Long operatorId, String operatorName, String fallback) {
        if (operatorId != null) {
            User u = userRepository.findByIdAndOrganizationId(operatorId, orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Operator not found with id: " + operatorId));
            op.setOperatorId(u.getId());
            op.setOperatorName(u.getFullName() != null && !u.getFullName().isBlank() ? u.getFullName() : u.getEmail());
        } else if (operatorName != null && !operatorName.isBlank()) {
            op.setOperatorName(operatorName.trim());
        } else if (op.getOperatorName() == null) {
            op.setOperatorName(fallback);
        }
    }

    private static BigDecimal elapsedMinutes(java.time.LocalDateTime from, java.time.LocalDateTime to) {
        if (from == null || to == null || to.isBefore(from)) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        long seconds = java.time.Duration.between(from, to).getSeconds();
        return BigDecimal.valueOf(seconds)
                .divide(new BigDecimal("60"), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal nonNegativeScaled(BigDecimal val, int scale, String field) {
        if (val.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException(field + " cannot be negative.");
        }
        return val.setScale(scale, RoundingMode.HALF_UP);
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateProductionOrderPdf(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + id));

        Organization org = order.getOrganization();
        Item product = order.getProduct();
        Warehouse srcWh = order.getSourceWarehouse();
        Warehouse fgWh = order.getFinishedGoodsWarehouse();
        String uom = order.getUnitOfMeasure() != null ? order.getUnitOfMeasure() : "";

        return LinearPdfBuilder.create("Production Job Traveler", order.getOrderNumber(), org.getName())
                .subtitle("Shop-Floor Work Order & BOM Pick List")
                .orgMeta(org.getCountry())
                .status(order.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Order Date", LinearPdfBuilder.formatDate(order.getOrderDate())),
                        LinearPdfBuilder.MetaField.mono("BOM Ref", order.getBomCodeSnapshot() != null
                                ? order.getBomCodeSnapshot() + (order.getBomRevisionSnapshot() != null ? " (" + order.getBomRevisionSnapshot() + ")" : "")
                                : "—"),
                        LinearPdfBuilder.MetaField.mono("Target Output", LinearPdfBuilder.formatQty(order.getProductionQuantity()) + " " + uom),
                        LinearPdfBuilder.MetaField.mono("Planned Window", LinearPdfBuilder.formatDate(order.getPlannedStartDate()) + " -> " + LinearPdfBuilder.formatDate(order.getPlannedEndDate()))
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Finished Product",
                                product.getName() + " (" + product.getItemCode() + ")",
                                "Planned Qty: " + LinearPdfBuilder.formatQty(order.getProductionQuantity()) + " " + uom,
                                "Produced / Received: " + LinearPdfBuilder.formatQty(order.getReceivedQuantity()) + " " + uom,
                                "FG Store: " + fgWh.getName() + " (" + fgWh.getWarehouseCode() + ")"
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Source Stores & Materials",
                                srcWh.getName() + " (" + srcWh.getWarehouseCode() + ")",
                                srcWh.getAddress(),
                                "BOM Components: " + order.getItems().size()
                        )
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 5f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("COMPONENT MATERIAL", 39f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("UOM", 9f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("REQUIRED", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("ISSUED", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("CONSUMED", 12f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("PENDING", 11f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (ProductionOrderItem item : order.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(item.getMaterial().getName(), item.getMaterial().getItemCode()),
                                        LinearPdfBuilder.mono(item.getUnitOfMeasure()),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getRequiredQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getIssuedQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getConsumedQuantity())),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatQty(item.getPendingQuantity()))
                                );
                            }
                        }
                )
                .qrCodeBlock(
                        "Shop-Floor Traveler Scan Code",
                        buildTravelerBarcodeLines(order),
                        "PLAAN:MO:" + order.getOrderNumber() + ":" + order.getId()
                )
                .notes("Shop-Floor Instructions", order.getNotes())
                .signatures("Stores Issue", "Production Supervisor", "QC Release")
                .build();
    }

    private List<String> buildTravelerBarcodeLines(ProductionOrder order) {
        List<String> lines = new ArrayList<>();
        lines.add("MO: " + order.getOrderNumber() + " (ID " + order.getId() + ")");
        lines.add("Product: " + order.getProduct().getItemCode() + " · Qty " + LinearPdfBuilder.formatQty(order.getProductionQuantity()));
        if (order.getOperations() != null && !order.getOperations().isEmpty()) {
            for (ProductionOrderOperation op : order.getOperations()) {
                lines.add("OP-" + op.getSequenceNo() + ": " + op.getOperationName()
                        + " [PLAAN:OP:" + order.getId() + ":" + op.getId() + "]");
            }
        }
        return lines;
    }
}
