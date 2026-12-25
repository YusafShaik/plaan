package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.SaveCustomMetricRequest;
import com.mandren.dto.response.CustomMetricDefinitionResponse;
import com.mandren.dto.response.CustomMetricValueResponse;
import com.mandren.entity.CustomMetricDefinition;
import com.mandren.entity.Customer;
import com.mandren.entity.Item;
import com.mandren.entity.Lead;
import com.mandren.entity.Organization;
import com.mandren.entity.ProductionOrder;
import com.mandren.entity.PurchaseInvoice;
import com.mandren.entity.PurchaseInvoiceStatus;
import com.mandren.entity.PurchaseOrder;
import com.mandren.entity.SalesInvoice;
import com.mandren.entity.SalesOrder;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.CustomMetricDefinitionRepository;
import com.mandren.repository.CustomerRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.LeadRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.ProductionOrderRepository;
import com.mandren.repository.PurchaseInvoiceRepository;
import com.mandren.repository.PurchaseOrderRepository;
import com.mandren.repository.SalesInvoiceRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.service.CustomMetricService;
import com.mandren.service.OrganizationConfigService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class CustomMetricServiceImpl implements CustomMetricService {

    public static final Set<String> VALID_ENTITIES = Set.of(
            "LEAD", "SALES_ORDER", "PURCHASE_ORDER", "SALES_INVOICE", "PURCHASE_INVOICE", "CUSTOMER", "ITEM", "PRODUCTION_ORDER");
    private static final Set<String> VALID_AGGREGATIONS = Set.of("COUNT", "SUM", "AVG");
    private static final Set<String> VALID_OPERATORS = Set.of("EQ", "NEQ", "GT", "GTE", "LT", "LTE");

    private final CustomMetricDefinitionRepository repository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationConfigService organizationConfigService;
    private final LeadRepository leadRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final SalesInvoiceRepository salesInvoiceRepository;
    private final CustomerRepository customerRepository;
    private final ItemRepository itemRepository;
    private final ProductionOrderRepository productionOrderRepository;

    @org.springframework.beans.factory.annotation.Autowired
    public CustomMetricServiceImpl(
            CustomMetricDefinitionRepository repository,
            OrganizationRepository organizationRepository,
            OrganizationConfigService organizationConfigService,
            LeadRepository leadRepository,
            SalesOrderRepository salesOrderRepository,
            PurchaseOrderRepository purchaseOrderRepository,
            PurchaseInvoiceRepository purchaseInvoiceRepository,
            SalesInvoiceRepository salesInvoiceRepository,
            CustomerRepository customerRepository,
            ItemRepository itemRepository,
            ProductionOrderRepository productionOrderRepository) {
        this.repository = repository;
        this.organizationRepository = organizationRepository;
        this.organizationConfigService = organizationConfigService;
        this.leadRepository = leadRepository;
        this.salesOrderRepository = salesOrderRepository;
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.purchaseInvoiceRepository = purchaseInvoiceRepository;
        this.salesInvoiceRepository = salesInvoiceRepository;
        this.customerRepository = customerRepository;
        this.itemRepository = itemRepository;
        this.productionOrderRepository = productionOrderRepository;
    }

    public CustomMetricServiceImpl(
            CustomMetricDefinitionRepository repository,
            OrganizationRepository organizationRepository,
            OrganizationConfigService organizationConfigService,
            LeadRepository leadRepository,
            SalesOrderRepository salesOrderRepository,
            PurchaseOrderRepository purchaseOrderRepository,
            PurchaseInvoiceRepository purchaseInvoiceRepository,
            SalesInvoiceRepository salesInvoiceRepository,
            CustomerRepository customerRepository,
            ItemRepository itemRepository) {
        this(repository, organizationRepository, organizationConfigService, leadRepository, salesOrderRepository,
                purchaseOrderRepoNullSafe(purchaseOrderRepository), purchaseInvoiceRepository, salesInvoiceRepository,
                customerRepository, itemRepository, null);
    }

    private static PurchaseOrderRepository purchaseOrderRepoNullSafe(PurchaseOrderRepository r) {
        return r;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CustomMetricDefinitionResponse> getDefinitions(Long orgId) {
        return repository.findByOrganizationIdOrderByIdAsc(orgId).stream()
                .map(this::map)
                .toList();
    }

    @Override
    @Transactional
    public CustomMetricDefinitionResponse createDefinition(Long orgId, SaveCustomMetricRequest request, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        CustomMetricDefinition def = CustomMetricDefinition.builder().organization(org).build();
        applyFields(def, request);
        return map(repository.save(def));
    }

    @Override
    @Transactional
    public CustomMetricDefinitionResponse updateDefinition(Long orgId, Long id, SaveCustomMetricRequest request, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        CustomMetricDefinition def = repository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Custom metric not found with id: " + id));
        applyFields(def, request);
        return map(repository.save(def));
    }

    @Override
    @Transactional
    public void deleteDefinition(Long orgId, Long id, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        CustomMetricDefinition def = repository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Custom metric not found with id: " + id));
        repository.delete(def);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CustomMetricValueResponse> evaluateMetrics(Long orgId) {
        return repository.findByOrganizationIdAndActiveTrueOrderByIdAsc(orgId).stream()
                .map(def -> new CustomMetricValueResponse(
                        def.getId(),
                        def.getName(),
                        def.getModule(),
                        def.getEntityType(),
                        def.getAggregation(),
                        def.getFormat(),
                        evaluateSingle(orgId, def)
                ))
                .toList();
    }

    private BigDecimal evaluateSingle(Long orgId, CustomMetricDefinition def) {
        List<RowSnapshot> rows = loadSnapshots(orgId, def.getEntityType()).stream()
                .filter(row -> matchesFilter(row, def))
                .toList();

        if ("COUNT".equals(def.getAggregation())) {
            return BigDecimal.valueOf(rows.size());
        }
        if (rows.isEmpty()) {
            return BigDecimal.ZERO;
        }
        BigDecimal sum = BigDecimal.ZERO;
        int count = 0;
        for (RowSnapshot row : rows) {
            BigDecimal num = toBigDecimal(extractField(row, def.getTargetField()));
            if (num != null) {
                sum = sum.add(num);
                count++;
            }
        }
        if ("AVG".equals(def.getAggregation())) {
            return count == 0 ? BigDecimal.ZERO : sum.divide(BigDecimal.valueOf(count), 2, RoundingMode.HALF_UP);
        }
        return sum.setScale(2, RoundingMode.HALF_UP);
    }

    private List<RowSnapshot> loadSnapshots(Long orgId, String entityType) {
        return switch (entityType) {
            case "LEAD" -> leadRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromLead)
                    .toList();
            case "SALES_ORDER" -> salesOrderRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromSalesOrder)
                    .toList();
            case "PURCHASE_ORDER" -> purchaseOrderRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromPurchaseOrder)
                    .toList();
            case "SALES_INVOICE" -> salesInvoiceRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromSalesInvoice)
                    .toList();
            case "PURCHASE_INVOICE" -> purchaseInvoiceRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromPurchaseInvoice)
                    .toList();
            case "CUSTOMER" -> customerRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromCustomer)
                    .toList();
            case "ITEM" -> itemRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromItem)
                    .toList();
            case "PRODUCTION_ORDER" -> productionOrderRepository == null ? List.of()
                    : productionOrderRepository.findAll(
                            (r, q, cb) -> cb.equal(r.get("organization").get("id"), orgId)).stream()
                    .map(this::fromProductionOrder)
                    .toList();
            default -> List.of();
        };
    }

    private RowSnapshot fromLead(Lead l) {
        return new RowSnapshot(
                Map.of(
                        "stage", l.getStage().name(),
                        "estimatedValue", l.getEstimatedValue() != null ? l.getEstimatedValue() : BigDecimal.ZERO
                ),
                l.getCustomFields()
        );
    }

    private RowSnapshot fromSalesOrder(SalesOrder s) {
        return new RowSnapshot(
                Map.of(
                        "status", s.getStatus().name(),
                        "totalAmount", s.getTotalAmount()
                ),
                s.getCustomFields()
        );
    }

    private RowSnapshot fromPurchaseOrder(PurchaseOrder p) {
        return new RowSnapshot(
                Map.of(
                        "status", p.getStatus().name(),
                        "totalAmount", p.getTotalAmount()
                ),
                p.getCustomFields()
        );
    }

    private RowSnapshot fromSalesInvoice(SalesInvoice i) {
        return new RowSnapshot(
                Map.of(
                        "status", i.getStatus().name(),
                        "totalAmount", i.getTotalAmount(),
                        "outstandingAmount", i.getOutstandingAmount()
                ),
                Map.of()
        );
    }

    private RowSnapshot fromPurchaseInvoice(PurchaseInvoice i) {
        boolean isOverdue = i.getStatus() == PurchaseInvoiceStatus.POSTED
                && i.getOutstandingAmount() != null
                && i.getOutstandingAmount().signum() > 0
                && i.getPaymentDueDate() != null
                && i.getPaymentDueDate().isBefore(LocalDate.now());
        return new RowSnapshot(
                Map.of(
                        "status", i.getStatus().name(),
                        "totalAmount", i.getTotalAmount(),
                        "outstandingAmount", i.getOutstandingAmount(),
                        "overdue", isOverdue
                ),
                Map.of()
        );
    }

    private RowSnapshot fromCustomer(Customer c) {
        return new RowSnapshot(
                Map.of(
                        "active", c.isActive(),
                        "creditLimit", c.getCreditLimit() != null ? c.getCreditLimit() : BigDecimal.ZERO
                ),
                c.getCustomFields()
        );
    }

    private RowSnapshot fromItem(Item it) {
        return new RowSnapshot(
                Map.of("active", it.isActive()),
                it.getCustomFields()
        );
    }

    private RowSnapshot fromProductionOrder(ProductionOrder mo) {
        BigDecimal prodQty = mo.getProductionQuantity() != null ? mo.getProductionQuantity() : BigDecimal.ZERO;
        BigDecimal recQty = mo.getReceivedQuantity() != null ? mo.getReceivedQuantity() : BigDecimal.ZERO;
        BigDecimal actualYield = (prodQty.signum() > 0 && recQty.signum() > 0)
                ? recQty.multiply(BigDecimal.valueOf(100)).divide(prodQty, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        return new RowSnapshot(
                Map.of(
                        "status", mo.getStatus().name(),
                        "productionQuantity", prodQty,
                        "receivedQuantity", recQty,
                        "actualYieldPercent", actualYield,
                        "scrapQuantity", mo.getScrapQuantity() != null ? mo.getScrapQuantity() : BigDecimal.ZERO,
                        "totalActualCost", mo.getTotalActualCost() != null ? mo.getTotalActualCost() : BigDecimal.ZERO,
                        "shortClosed", mo.isShortClosed()
                ),
                Map.of()
        );
    }

    private boolean matchesFilter(RowSnapshot row, CustomMetricDefinition def) {
        if (def.getFilterField() == null || def.getFilterField().isBlank() || def.getFilterValue() == null) {
            return true;
        }
        String op = def.getFilterOperator() != null ? def.getFilterOperator().toUpperCase() : "EQ";
        Object actual = extractField(row, def.getFilterField());
        if (actual == null) {
            return "NEQ".equals(op);
        }
        String expected = def.getFilterValue().trim();
        BigDecimal aNum = toBigDecimal(actual);
        BigDecimal eNum = toBigDecimal(expected);
        if (aNum != null && eNum != null) {
            int cmp = aNum.compareTo(eNum);
            return switch (op) {
                case "EQ" -> cmp == 0;
                case "NEQ" -> cmp != 0;
                case "GT" -> cmp > 0;
                case "GTE" -> cmp >= 0;
                case "LT" -> cmp < 0;
                case "LTE" -> cmp <= 0;
                default -> true;
            };
        }
        boolean eq = String.valueOf(actual).trim().equalsIgnoreCase(expected);
        return "NEQ".equals(op) ? !eq : eq;
    }

    private Object extractField(RowSnapshot row, String field) {
        if (field == null || field.isBlank()) return null;
        if (field.startsWith("custom_fields.")) {
            String key = field.substring("custom_fields.".length());
            return row.customFields != null ? row.customFields.get(key) : null;
        }
        return row.core.get(field);
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value == null) return null;
        if (value instanceof BigDecimal bd) return bd;
        if (value instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        try {
            return new BigDecimal(String.valueOf(value).trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private void applyFields(CustomMetricDefinition def, SaveCustomMetricRequest req) {
        String entity = req.entityType().trim().toUpperCase();
        String agg = req.aggregation().trim().toUpperCase();
        if (!VALID_ENTITIES.contains(entity)) {
            throw new IllegalArgumentException("Unsupported metric entityType: " + entity);
        }
        if (!VALID_AGGREGATIONS.contains(agg)) {
            throw new IllegalArgumentException("Unsupported aggregation: " + agg);
        }
        if (!"COUNT".equals(agg) && (req.targetField() == null || req.targetField().isBlank())) {
            throw new IllegalArgumentException("Target field is required for SUM and AVG metrics");
        }
        String op = req.filterOperator() != null && !req.filterOperator().isBlank()
                ? req.filterOperator().trim().toUpperCase()
                : "EQ";
        if (!VALID_OPERATORS.contains(op)) {
            throw new IllegalArgumentException("Unsupported filter operator: " + op);
        }
        def.setName(req.name().trim());
        def.setModule(req.module() != null && !req.module().isBlank() ? req.module().trim().toUpperCase() : null);
        def.setEntityType(entity);
        def.setAggregation(agg);
        def.setTargetField(req.targetField() != null && !req.targetField().isBlank() ? req.targetField().trim() : null);
        def.setFilterField(req.filterField() != null && !req.filterField().isBlank() ? req.filterField().trim() : null);
        def.setFilterOperator(op);
        def.setFilterValue(req.filterValue() != null && !req.filterValue().isBlank() ? req.filterValue().trim() : null);
        def.setFormat("CURRENCY".equalsIgnoreCase(req.format()) ? "CURRENCY" : "NUMBER");
        def.setActive(req.active() == null || req.active());
    }

    private void ensureCanConfigure(Long orgId, boolean isPlatformAdmin) {
        if (isPlatformAdmin) return;
        if (!organizationConfigService.getConfig(orgId).allowOrgAdminCustomization()) {
            throw new AccessDeniedException("Metric customization is managed by the Platform Administrator.");
        }
    }

    private CustomMetricDefinitionResponse map(CustomMetricDefinition d) {
        return new CustomMetricDefinitionResponse(
                d.getId(),
                d.getName(),
                d.getModule(),
                d.getEntityType(),
                d.getAggregation(),
                d.getTargetField(),
                d.getFilterField(),
                d.getFilterOperator(),
                d.getFilterValue(),
                d.getFormat(),
                d.isActive()
        );
    }

    private record RowSnapshot(Map<String, Object> core, Map<String, Object> customFields) {}
}
