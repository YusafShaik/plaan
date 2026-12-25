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
import com.mandren.dto.request.CreateSalesOrderRequest;
import com.mandren.dto.request.SalesOrderItemRequest;
import com.mandren.dto.request.UpdateSalesOrderRequest;
import com.mandren.dto.response.HsnTaxSummaryResponse;
import com.mandren.dto.response.LinkedProductionOrderSummary;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.SalesOrderItemResponse;
import com.mandren.dto.response.SalesOrderResponse;
import com.mandren.dto.response.SalesOrderStockAvailabilityItemResponse;
import com.mandren.dto.response.SalesOrderStockAvailabilityResponse;
import com.mandren.dto.response.SalesOrderSummaryResponse;
import com.mandren.entity.BomStatus;
import com.mandren.entity.Customer;
import com.mandren.entity.GstHeaderTotals;
import com.mandren.entity.Item;
import com.mandren.entity.Organization;
import com.mandren.entity.ProductionOrder;
import com.mandren.entity.SalesOrder;
import com.mandren.entity.SalesOrderItem;
import com.mandren.entity.SalesOrderStatus;
import com.mandren.entity.Warehouse;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.BomRepository;
import com.mandren.repository.CustomerRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.ProductionOrderRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.repository.StockMovementRepository;
import com.mandren.repository.WarehouseRepository;
import com.mandren.entity.StockReservationRefType;
import com.mandren.service.SalesOrderService;
import com.mandren.service.StockAvailabilityService;
import com.mandren.service.StockReservationService;
import com.mandren.service.TaxCalculationService;
import com.mandren.util.LinearPdfBuilder;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class SalesOrderServiceImpl implements SalesOrderService {

    private final SalesOrderRepository salesOrderRepository;
    private final OrganizationRepository organizationRepository;
    private final CustomerRepository customerRepository;
    private final WarehouseRepository warehouseRepository;
    private final ItemRepository itemRepository;
    private final BomRepository bomRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final com.mandren.service.ApprovalSubmissionService approvalSubmissionService;
    private final com.mandren.service.CustomerCreditService customerCreditService;
    private final com.mandren.service.CustomFieldService customFieldService;
    private final StockMovementRepository stockMovementRepository;
    private final StockAvailabilityService stockAvailabilityService;
    private final StockReservationService stockReservationService;
    private final TaxCalculationService taxCalculationService;

    private static final String SO_PREFIX = "SO-";

    @Override
    @Transactional(readOnly = true)
    public PageResponse<SalesOrderResponse> getSalesOrders(Long orgId, String search, SalesOrderStatus status, Long customerId, Pageable pageable) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Specification<SalesOrder> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organization").get("id"), orgId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (customerId != null) {
                predicates.add(cb.equal(root.get("customer").get("id"), customerId));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                Predicate numLike = cb.like(cb.lower(root.get("orderNumber")), pattern);
                Predicate custNameLike = cb.like(cb.lower(root.get("customer").get("name")), pattern);
                Predicate custCodeLike = cb.like(cb.lower(root.get("customer").get("customerCode")), pattern);
                Predicate poRefLike = cb.like(cb.lower(root.get("customerPoReference")), pattern);
                Predicate notesLike = cb.like(cb.lower(root.get("notes")), pattern);
                predicates.add(cb.or(numLike, custNameLike, custCodeLike, poRefLike, notesLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<SalesOrder> orderPage = salesOrderRepository.findAll(spec, pageable);
        return PageResponse.from(orderPage.map(this::mapToResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public SalesOrderResponse getSalesOrderById(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        SalesOrder order = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + id));
        return mapToResponse(order);
    }

    @Override
    @Transactional(readOnly = true)
    public SalesOrderSummaryResponse getSummary(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        long total = salesOrderRepository.countByOrganizationId(orgId);
        long draft = salesOrderRepository.countByOrganizationIdAndStatus(orgId, SalesOrderStatus.DRAFT);
        long confirmed = salesOrderRepository.countByOrganizationIdAndStatus(orgId, SalesOrderStatus.CONFIRMED);
        long cancelled = salesOrderRepository.countByOrganizationIdAndStatus(orgId, SalesOrderStatus.CANCELLED);
        BigDecimal totalValue = salesOrderRepository.sumTotalValueByOrganizationId(orgId);
        return new SalesOrderSummaryResponse(total, draft, confirmed, cancelled, totalValue);
    }

    @Override
    @Transactional(readOnly = true)
    public String getNextSalesOrderNumber(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        int maxNum = salesOrderRepository.findMaxSalesOrderNumberByOrganizationId(orgId);
        return String.format("%s%03d", SO_PREFIX, maxNum + 1);
    }

    @Override
    @Transactional
    public SalesOrderResponse createSalesOrder(Long orgId, CreateSalesOrderRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        String finalNumber;
        if (request.orderNumber() != null && !request.orderNumber().trim().isBlank()) {
            finalNumber = request.orderNumber().trim().toUpperCase();
        } else {
            finalNumber = getNextSalesOrderNumber(orgId);
        }

        if (salesOrderRepository.existsByOrganizationIdAndOrderNumberIgnoreCase(orgId, finalNumber)) {
            throw new IllegalArgumentException("Sales order number '" + finalNumber + "' is already in use in this organization");
        }

        Customer customer = customerRepository.findByIdAndOrganizationId(request.customerId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + request.customerId()));

        if (!customer.isActive()) {
            throw new IllegalArgumentException("Cannot create sales order for inactive customer: " + customer.getName());
        }

        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(request.dispatchWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch warehouse not found with id: " + request.dispatchWarehouseId()));

        if (!warehouse.isActive()) {
            throw new IllegalArgumentException("Cannot create sales order for inactive warehouse: " + warehouse.getName());
        }

        String billingAddr = request.billingAddress() != null && !request.billingAddress().trim().isBlank()
                ? request.billingAddress().trim()
                : customer.getBillingAddress();

        String shippingAddr = request.shippingAddress() != null && !request.shippingAddress().trim().isBlank()
                ? request.shippingAddress().trim()
                : (customer.getShippingAddress() != null ? customer.getShippingAddress() : customer.getBillingAddress());

        SalesOrderStatus initialStatus = request.status() != null ? request.status() : SalesOrderStatus.DRAFT;

        SalesOrder order = SalesOrder.builder()
                .organization(org)
                .orderNumber(finalNumber)
                .customer(customer)
                .dispatchWarehouse(warehouse)
                .orderDate(request.orderDate())
                .expectedDeliveryDate(request.expectedDeliveryDate())
                .customerPoReference(cleanString(request.customerPoReference()))
                .billingAddress(billingAddr)
                .shippingAddress(shippingAddr)
                .notes(cleanString(request.notes()))
                .status(SalesOrderStatus.DRAFT)
                .currency(org.getBaseCurrency() != null ? org.getBaseCurrency() : "INR")
                .totalAmount(BigDecimal.ZERO)
                .customFields(customFieldService.validateAndNormalize(orgId, "SALES_ORDER", request.customFields()))
                .build();

        validateAndAttachItems(order, request.items(), orgId);

        if (initialStatus == SalesOrderStatus.CONFIRMED && order.getItems().isEmpty()) {
            throw new IllegalArgumentException("At least one item is required before confirming the sales order");
        }

        SalesOrder saved = salesOrderRepository.save(order);
        if (initialStatus == SalesOrderStatus.CONFIRMED) {
            if (approvalSubmissionService.submitIfRequired(
                            orgId,
                            com.mandren.entity.ApprovalEntityType.SALES_ORDER,
                            saved.getId(),
                            saved.getOrderNumber(),
                            "Sales Order " + saved.getOrderNumber() + " · " + customer.getName(),
                            saved.getTotalAmount(),
                            saved.getCustomFields()).isPresent()) {
                saved.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
                saved = salesOrderRepository.save(saved);
            } else {
                customerCreditService.validateCreditForOrder(orgId, customer.getId(), saved.getTotalAmount());
                saved.setStatus(SalesOrderStatus.CONFIRMED);
                saved = salesOrderRepository.save(saved);
                stockReservationService.reserveForSalesOrder(saved);
            }
        }
        log.info("Sales Order created: id={}, orderNumber={}, orgId={}, status={}", saved.getId(), saved.getOrderNumber(), orgId, saved.getStatus());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesOrderResponse updateSalesOrder(Long orgId, Long id, UpdateSalesOrderRequest request) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        SalesOrder order = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + id));

        if (order.getStatus() != SalesOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft sales orders can be edited. Current status: " + order.getStatus());
        }

        Customer customer = customerRepository.findByIdAndOrganizationId(request.customerId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found with id: " + request.customerId()));

        if (!customer.isActive() && !customer.getId().equals(order.getCustomer().getId())) {
            throw new IllegalArgumentException("Cannot assign sales order to inactive customer: " + customer.getName());
        }

        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(request.dispatchWarehouseId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch warehouse not found with id: " + request.dispatchWarehouseId()));

        if (!warehouse.isActive() && !warehouse.getId().equals(order.getDispatchWarehouse().getId())) {
            throw new IllegalArgumentException("Cannot assign sales order to inactive warehouse: " + warehouse.getName());
        }

        order.setCustomer(customer);
        order.setDispatchWarehouse(warehouse);
        order.setOrderDate(request.orderDate());
        order.setExpectedDeliveryDate(request.expectedDeliveryDate());
        order.setCustomerPoReference(cleanString(request.customerPoReference()));
        if (request.billingAddress() != null) {
            order.setBillingAddress(cleanString(request.billingAddress()));
        }
        if (request.shippingAddress() != null) {
            order.setShippingAddress(cleanString(request.shippingAddress()));
        }
        order.setNotes(cleanString(request.notes()));
        if (request.customFields() != null) {
            order.setCustomFields(customFieldService.validateAndNormalize(orgId, "SALES_ORDER", request.customFields()));
        }

        order.clearItems();
        validateAndAttachItems(order, request.items(), orgId);

        SalesOrder saved = salesOrderRepository.save(order);
        log.info("Sales Order updated: id={}, orderNumber={}, orgId={}", saved.getId(), saved.getOrderNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesOrderResponse confirmSalesOrder(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        SalesOrder order = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + id));

        if (order.getStatus() != SalesOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft sales orders can be confirmed. Current status: " + order.getStatus());
        }

        if (order.getItems().isEmpty()) {
            throw new IllegalStateException("At least one item is required before confirming the sales order");
        }

        if (!order.getCustomer().isActive()) {
            throw new IllegalStateException("Customer is inactive: " + order.getCustomer().getName());
        }

        if (!order.getDispatchWarehouse().isActive()) {
            throw new IllegalStateException("Dispatch warehouse is inactive: " + order.getDispatchWarehouse().getName());
        }

        for (SalesOrderItem item : order.getItems()) {
            if (!item.getItem().isActive()) {
                throw new IllegalStateException("Item is inactive: " + item.getItem().getName());
            }
        }

        if (order.getApprovalState() != com.mandren.entity.ApprovalState.APPROVED
                && approvalSubmissionService.submitIfRequired(
                        orgId,
                        com.mandren.entity.ApprovalEntityType.SALES_ORDER,
                        order.getId(),
                        order.getOrderNumber(),
                        "Sales Order " + order.getOrderNumber() + " · " + order.getCustomer().getName(),
                        order.getTotalAmount(),
                        order.getCustomFields()).isPresent()) {
            order.setApprovalState(com.mandren.entity.ApprovalState.PENDING_APPROVAL);
            return mapToResponse(salesOrderRepository.save(order));
        }

        customerCreditService.validateCreditForOrder(orgId, order.getCustomer().getId(), order.getTotalAmount());

        order.setStatus(SalesOrderStatus.CONFIRMED);
        SalesOrder saved = salesOrderRepository.save(order);
        stockReservationService.reserveForSalesOrder(saved);
        log.info("Sales Order confirmed: id={}, orderNumber={}, orgId={}", saved.getId(), saved.getOrderNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public SalesOrderResponse cancelSalesOrder(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        SalesOrder order = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + id));

        if (order.getStatus() == SalesOrderStatus.CANCELLED) {
            throw new IllegalStateException("Sales order is already cancelled");
        }

        boolean hasDispatched = order.getItems().stream()
                .anyMatch(it -> it.getDispatchedQuantity() != null && it.getDispatchedQuantity().compareTo(BigDecimal.ZERO) > 0);
        if (hasDispatched || order.getStatus() == SalesOrderStatus.PARTIALLY_DISPATCHED || order.getStatus() == SalesOrderStatus.FULLY_DISPATCHED) {
            throw new IllegalStateException("Cannot cancel sales order with posted dispatches. Current status: " + order.getStatus());
        }

        order.setStatus(SalesOrderStatus.CANCELLED);
        SalesOrder saved = salesOrderRepository.save(order);
        stockReservationService.releaseReservations(orgId, StockReservationRefType.SALES_ORDER, saved.getId());
        log.info("Sales Order cancelled: id={}, orderNumber={}, orgId={}", saved.getId(), saved.getOrderNumber(), orgId);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deleteSalesOrder(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        SalesOrder order = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + id));

        if (order.getStatus() != SalesOrderStatus.DRAFT) {
            throw new IllegalStateException("Only draft sales orders can be deleted. Current status: " + order.getStatus());
        }

        salesOrderRepository.delete(order);
        log.info("Sales Order deleted: id={}, orderNumber={}, orgId={}", order.getId(), order.getOrderNumber(), orgId);
    }

    @Override
    @Transactional(readOnly = true)
    public SalesOrderStockAvailabilityResponse checkStockAvailability(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }

        SalesOrder order = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales Order not found with id: " + id));

        Long dispatchWarehouseId = order.getDispatchWarehouse().getId();
        int shortageCount = 0;
        int availableCount = 0;
        List<SalesOrderStockAvailabilityItemResponse> items = new ArrayList<>();

        for (SalesOrderItem item : order.getItems()) {
            BigDecimal physicalOnHand = stockAvailabilityService.getOnHand(orgId, item.getItem().getId(), dispatchWarehouseId);
            BigDecimal reserved = stockAvailabilityService.getReserved(orgId, item.getItem().getId(), dispatchWarehouseId);
            BigDecimal netAvailable = stockAvailabilityService.getAvailable(orgId, item.getItem().getId(), dispatchWarehouseId);
            BigDecimal onHand = stockAvailabilityService.getAvailableExcludingReference(
                    orgId, item.getItem().getId(), dispatchWarehouseId, StockReservationRefType.SALES_ORDER, order.getId()
            );
            if (onHand == null) {
                onHand = BigDecimal.ZERO;
            }

            BigDecimal ordered = item.getOrderedQuantity();
            BigDecimal dispatched = item.getDispatchedQuantity() != null ? item.getDispatchedQuantity() : BigDecimal.ZERO;
            BigDecimal pending = ordered.subtract(dispatched);
            if (pending.compareTo(BigDecimal.ZERO) < 0) {
                pending = BigDecimal.ZERO;
            }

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

            items.add(SalesOrderStockAvailabilityItemResponse.builder()
                    .itemId(item.getItem().getId())
                    .itemCode(item.getItem().getItemCode())
                    .itemName(item.getItem().getName())
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .orderedQuantity(ordered)
                    .dispatchedQuantity(dispatched)
                    .pendingQuantity(pending)
                    .onHandQuantity(onHand)
                    .physicalOnHandQuantity(physicalOnHand)
                    .reservedQuantity(reserved)
                    .availableQuantity(netAvailable)
                    .shortageQuantity(shortage)
                    .status(status)
                    .build());
        }

        String overallStatus = shortageCount > 0 ? "STOCK_SHORTAGE" : "AVAILABLE";

        return SalesOrderStockAvailabilityResponse.builder()
                .salesOrderId(order.getId())
                .orderNumber(order.getOrderNumber())
                .dispatchWarehouseId(dispatchWarehouseId)
                .dispatchWarehouseCode(order.getDispatchWarehouse().getWarehouseCode())
                .dispatchWarehouseName(order.getDispatchWarehouse().getName())
                .overallStatus(overallStatus)
                .totalItems(items.size())
                .availableItems(availableCount)
                .shortageItems(shortageCount)
                .items(items)
                .build();
    }

    private void validateAndAttachItems(SalesOrder order, List<SalesOrderItemRequest> itemRequests, Long orgId) {
        if (itemRequests == null || itemRequests.isEmpty()) {
            order.setSubtotal(BigDecimal.ZERO);
            order.setTaxAmount(BigDecimal.ZERO);
            order.setGstTotals(GstHeaderTotals.zero());
            order.setTotalAmount(BigDecimal.ZERO);
            return;
        }

        TaxCalculationService.OrgTaxContext taxCtx = taxCalculationService.resolveContext(
                orgId, order.getCustomer() != null ? order.getCustomer().getTaxId() : null);

        Set<Long> seenItemIds = new HashSet<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;

        for (SalesOrderItemRequest req : itemRequests) {
            if (!seenItemIds.add(req.itemId())) {
                throw new IllegalArgumentException("Duplicate item found: item with id " + req.itemId() + " is included multiple times in the sales order");
            }

            Item item = itemRepository.findByIdAndOrganizationId(req.itemId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Item not found with id: " + req.itemId()));

            if (!item.isActive()) {
                throw new IllegalArgumentException("Cannot add inactive item to sales order: " + item.getName());
            }

            if (req.orderedQuantity() == null || req.orderedQuantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Quantity must be greater than zero for item: " + item.getName());
            }

            if (req.unitPrice() == null || req.unitPrice().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Unit price cannot be negative for item: " + item.getName());
            }

            String hsn = taxCalculationService.resolveHsnCode(req.hsnCode(), item);
            BigDecimal gstPct = taxCalculationService.resolveEffectiveGstPercent(req.gstPercent(), item, taxCtx);
            TaxCalculationService.LineCalculation calc = taxCalculationService.computeLine(
                    hsn, req.orderedQuantity(), req.unitPrice(),
                    req.discountPercent(), req.discountAmount(), gstPct, taxCtx.gstMode());

            SalesOrderItem orderItem = SalesOrderItem.builder()
                    .salesOrder(order)
                    .item(item)
                    .unitOfMeasure(item.getUnitOfMeasure())
                    .orderedQuantity(req.orderedQuantity())
                    .unitPrice(req.unitPrice().setScale(2, RoundingMode.HALF_UP))
                    .lineAmount(calc.taxableAmount())
                    .build();
            TaxCalculationService.applyToLine(orderItem, calc);

            order.addItem(orderItem);
            subtotal = subtotal.add(calc.taxableAmount());
            taxTotal = taxTotal.add(calc.taxAmount());
            total = total.add(calc.lineTotal());
        }

        order.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        order.setTaxAmount(taxTotal.setScale(2, RoundingMode.HALF_UP));
        order.setGstTotals(taxCalculationService.aggregateHeaderTotals(order.getItems(), taxCtx.gstMode()));
        order.setTotalAmount(total.setScale(2, RoundingMode.HALF_UP));
    }

    private String cleanString(String s) {
        if (s == null || s.trim().isBlank()) {
            return null;
        }
        return s.trim();
    }

    private SalesOrderResponse mapToResponse(SalesOrder o) {
        Long orgId = o.getOrganization().getId();
        List<ProductionOrder> allLinked = productionOrderRepository.findByOrganizationIdAndSalesOrderIdOrderByIdDesc(orgId, o.getId());
        java.util.Map<Long, List<LinkedProductionOrderSummary>> linkedByLineId = new java.util.HashMap<>();
        for (ProductionOrder po : allLinked) {
            Long lineId = po.getSalesOrderItem() != null ? po.getSalesOrderItem().getId() : null;
            if (lineId != null) {
                linkedByLineId.computeIfAbsent(lineId, k -> new ArrayList<>())
                        .add(new LinkedProductionOrderSummary(
                                po.getId(),
                                po.getOrderNumber(),
                                po.getProductionQuantity(),
                                po.getReceivedQuantity(),
                                po.getStatus()
                        ));
            }
        }

        List<SalesOrderItemResponse> itemResponses = o.getItems().stream()
                .map(it -> {
                    BigDecimal dispatched = it.getDispatchedQuantity() != null ? it.getDispatchedQuantity() : BigDecimal.ZERO;
                    BigDecimal pending = it.getOrderedQuantity().subtract(dispatched);
                    if (pending.compareTo(BigDecimal.ZERO) < 0) {
                        pending = BigDecimal.ZERO;
                    }
                    boolean hasActiveBom = bomRepository.existsByOrganizationIdAndProductIdAndStatus(
                            orgId, it.getItem().getId(), BomStatus.ACTIVE);
                    return new SalesOrderItemResponse(
                            it.getId(),
                            it.getItem().getId(),
                            it.getItem().getItemCode(),
                            it.getItem().getName(),
                            it.getUnitOfMeasure(),
                            it.getHsnCode() != null ? it.getHsnCode() : it.getItem().getHsnCode(),
                            it.getOrderedQuantity(),
                            it.getUnitPrice(),
                            it.getDiscountPercent(),
                            it.getDiscountAmount(),
                            it.getTaxableAmount(),
                            it.getGstPercent(),
                            it.getCgstAmount(),
                            it.getSgstAmount(),
                            it.getIgstAmount(),
                            it.getLineTotal(),
                            it.getLineAmount(),
                            dispatched,
                            pending,
                            hasActiveBom,
                            linkedByLineId.getOrDefault(it.getId(), List.of())
                    );
                })
                .toList();

        GstHeaderTotals gst = o.getGstTotals() != null ? o.getGstTotals() : GstHeaderTotals.zero();
        List<HsnTaxSummaryResponse> hsnSummary = taxCalculationService.summarizeByHsn(o.getItems());

        return new SalesOrderResponse(
                o.getId(),
                o.getOrderNumber(),
                o.getCustomer().getId(),
                o.getCustomer().getCustomerCode(),
                o.getCustomer().getName(),
                o.getDispatchWarehouse().getId(),
                o.getDispatchWarehouse().getWarehouseCode(),
                o.getDispatchWarehouse().getName(),
                o.getOrderDate(),
                o.getExpectedDeliveryDate(),
                o.getCustomerPoReference(),
                o.getBillingAddress(),
                o.getShippingAddress(),
                o.getNotes(),
                o.getStatus(),
                o.getApprovalState() != null ? o.getApprovalState() : com.mandren.entity.ApprovalState.NOT_REQUIRED,
                o.getSubtotal(),
                gst.getDiscountAmount(),
                o.getTaxAmount(),
                gst.getCgstAmount(),
                gst.getSgstAmount(),
                gst.getIgstAmount(),
                gst.getGstMode(),
                hsnSummary,
                o.getTotalAmount(),
                o.getCurrency(),
                o.getItems().size(),
                itemResponses,
                o.getCustomFields() != null ? o.getCustomFields() : java.util.Map.of(),
                o.getCreatedAt(),
                o.getUpdatedAt()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateSalesOrderPdf(Long orgId, Long id) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        SalesOrder o = salesOrderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales order not found with id: " + id));

        Organization org = o.getOrganization();
        Customer c = o.getCustomer();
        Warehouse w = o.getDispatchWarehouse();
        String currencyStr = LinearPdfBuilder.normalizeCurrencyCode(
                o.getCurrency() != null && !o.getCurrency().isBlank()
                        ? o.getCurrency()
                        : org.getBaseCurrency()
        );
        String billAddress = o.getBillingAddress() != null && !o.getBillingAddress().isBlank()
                ? o.getBillingAddress() : c.getBillingAddress();
        String shipAddress = o.getShippingAddress() != null && !o.getShippingAddress().isBlank()
                ? o.getShippingAddress() : c.getShippingAddress();

        return LinearPdfBuilder.create("Sales Order", o.getOrderNumber(), org.getName())
                .subtitle("Order Confirmation & Commercial Terms")
                .orgMeta(org.getCountry())
                .status(o.getStatus().name())
                .metaStrip(
                        LinearPdfBuilder.MetaField.mono("Order Date", LinearPdfBuilder.formatDate(o.getOrderDate())),
                        LinearPdfBuilder.MetaField.mono("Expected Delivery", LinearPdfBuilder.formatDate(o.getExpectedDeliveryDate())),
                        LinearPdfBuilder.MetaField.mono("Customer PO", o.getCustomerPoReference() != null && !o.getCustomerPoReference().isBlank() ? o.getCustomerPoReference() : "—"),
                        LinearPdfBuilder.MetaField.mono("Currency", currencyStr)
                )
                .parties(
                        LinearPdfBuilder.PartyBlock.of(
                                "Customer / Bill To",
                                c.getName() + " (" + c.getCustomerCode() + ")",
                                c.getTaxId() != null && !c.getTaxId().isBlank() ? "Tax ID: " + c.getTaxId() : null,
                                c.getContactPerson() != null && !c.getContactPerson().isBlank() ? "Attn: " + c.getContactPerson() : null,
                                c.getEmail(),
                                c.getPhone(),
                                billAddress
                        ),
                        LinearPdfBuilder.PartyBlock.of(
                                "Ship To & Fulfillment",
                                shipAddress != null && !shipAddress.isBlank() ? shipAddress : "Same as billing address",
                                "Dispatch Warehouse: " + w.getName() + " (" + w.getWarehouseCode() + ")",
                                "Line Items: " + o.getItems().size()
                        )
                )
                .heroCallout(
                        LinearPdfBuilder.formatMoney(o.getTotalAmount(), currencyStr)
                                + (o.getExpectedDeliveryDate() != null ? " scheduled " + LinearPdfBuilder.formatDate(o.getExpectedDeliveryDate()) : " order total")
                )
                .table(
                        List.of(
                                new LinearPdfBuilder.ColumnSpec("#", 5f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("ITEM", 39f, LinearPdfBuilder.Align.LEFT),
                                new LinearPdfBuilder.ColumnSpec("UOM", 9f, LinearPdfBuilder.Align.CENTER),
                                new LinearPdfBuilder.ColumnSpec("QTY", 11f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("UNIT PRICE", 18f, LinearPdfBuilder.Align.RIGHT),
                                new LinearPdfBuilder.ColumnSpec("AMOUNT", 18f, LinearPdfBuilder.Align.RIGHT)
                        ),
                        writer -> {
                            int idx = 1;
                            for (SalesOrderItem item : o.getItems()) {
                                writer.addRow(
                                        LinearPdfBuilder.muted(String.valueOf(idx++)),
                                        LinearPdfBuilder.item(item.getItem().getName(), item.getItem().getItemCode()),
                                        LinearPdfBuilder.mono(item.getUnitOfMeasure()),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatQty(item.getOrderedQuantity())),
                                        LinearPdfBuilder.num(LinearPdfBuilder.formatMoney(item.getUnitPrice(), currencyStr)),
                                        LinearPdfBuilder.numBold(LinearPdfBuilder.formatMoney(item.getLineAmount(), currencyStr))
                                );
                            }
                        }
                )
                .notesAndTotals(
                        "Order Notes & Terms",
                        o.getNotes(),
                        LinearPdfBuilder.TotalLine.row("Line Items", String.valueOf(o.getItems().size())),
                        LinearPdfBuilder.TotalLine.grandTotal("Order Total (" + currencyStr + ")", LinearPdfBuilder.formatMoney(o.getTotalAmount(), currencyStr))
                )
                .signatures("Prepared By", "Customer Acknowledgment")
                .build();
    }
}
