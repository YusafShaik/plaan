package si.plaan;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;
import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.dto.response.CustomMetricValueResponse;
import si.plaan.entity.CustomMetricDefinition;
import si.plaan.entity.LeadStage;
import si.plaan.entity.ProductionOrderStatus;
import si.plaan.entity.PurchaseInvoice;
import si.plaan.entity.PurchaseInvoiceStatus;
import si.plaan.entity.PurchaseOrderStatus;
import si.plaan.entity.SalesInvoiceStatus;
import si.plaan.entity.SalesOrderStatus;
import si.plaan.industry.IndustryPackCatalog;
import si.plaan.industry.IndustryPackDefinition;
import si.plaan.repository.CustomMetricDefinitionRepository;
import si.plaan.repository.CustomerRepository;
import si.plaan.repository.ItemRepository;
import si.plaan.repository.LeadRepository;
import si.plaan.repository.OrganizationRepository;
import si.plaan.repository.PurchaseInvoiceRepository;
import si.plaan.repository.PurchaseOrderRepository;
import si.plaan.repository.SalesInvoiceRepository;
import si.plaan.repository.SalesOrderRepository;
import si.plaan.service.OrganizationConfigService;
import si.plaan.service.impl.CustomMetricServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class IndustryPackCatalogTests {

    @Mock private CustomMetricDefinitionRepository metricRepo;
    @Mock private OrganizationRepository orgRepo;
    @Mock private OrganizationConfigService orgConfigService;
    @Mock private LeadRepository leadRepo;
    @Mock private SalesOrderRepository salesOrderRepo;
    @Mock private PurchaseOrderRepository purchaseOrderRepo;
    @Mock private PurchaseInvoiceRepository purchaseInvoiceRepo;
    @Mock private SalesInvoiceRepository salesInvoiceRepo;
    @Mock private CustomerRepository customerRepo;
    @Mock private ItemRepository itemRepo;

    @Test
    void allIndustryPackMetricsReferenceValidEntitiesAndStatusEnums() {
        List<IndustryPackDefinition> packs = IndustryPackCatalog.all();
        assertEquals(7, packs.size(), "Expected 7 industry packs in catalog");
        assertTrue(IndustryPackCatalog.find("ENGINEERING_ETO").isPresent());
        assertTrue(IndustryPackCatalog.find("PRECISION_JOB_SHOP").isPresent());

        for (IndustryPackDefinition pack : packs) {
            for (SaveCustomMetricRequest m : pack.metrics()) {
                assertTrue(
                        CustomMetricServiceImpl.VALID_ENTITIES.contains(m.entityType()),
                        () -> pack.id() + " metric '" + m.name() + "' has invalid entityType: " + m.entityType()
                );

                if (("status".equals(m.filterField()) || "stage".equals(m.filterField()))
                        && m.filterValue() != null) {
                    assertDoesNotThrow(
                            () -> validateEnumValue(m.entityType(), m.filterValue()),
                            () -> pack.id() + " metric '" + m.name() + "' has invalid status/stage '"
                                    + m.filterValue() + "' for entity " + m.entityType()
                    );
                }
            }
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void retailGroceryOverdueApCountsOnlyOverduePostedPurchaseInvoicesWithBalance() {
        CustomMetricServiceImpl service = new CustomMetricServiceImpl(
                metricRepo, orgRepo, orgConfigService, leadRepo, salesOrderRepo,
                purchaseOrderRepo, purchaseInvoiceRepo, salesInvoiceRepo, customerRepo, itemRepo
        );

        IndustryPackDefinition retail = IndustryPackCatalog.find("RETAIL_GROCERY").orElseThrow();
        SaveCustomMetricRequest overdueApReq = retail.metrics().stream()
                .filter(m -> "Overdue AP".equals(m.name()))
                .findFirst()
                .orElseThrow();

        CustomMetricDefinition def = CustomMetricDefinition.builder()
                .name(overdueApReq.name())
                .module(overdueApReq.module())
                .entityType(overdueApReq.entityType())
                .aggregation(overdueApReq.aggregation())
                .filterField(overdueApReq.filterField())
                .filterOperator(overdueApReq.filterOperator())
                .filterValue(overdueApReq.filterValue())
                .format("NUMBER")
                .active(true)
                .build();
        def.setId(1L);

        LocalDate today = LocalDate.now();
        PurchaseInvoice overduePosted = PurchaseInvoice.builder()
                .status(PurchaseInvoiceStatus.POSTED)
                .outstandingAmount(new BigDecimal("1200.00"))
                .paymentDueDate(today.minusDays(3))
                .build();
        PurchaseInvoice settledPosted = PurchaseInvoice.builder()
                .status(PurchaseInvoiceStatus.POSTED)
                .outstandingAmount(BigDecimal.ZERO)
                .paymentDueDate(today.minusDays(5))
                .build();
        PurchaseInvoice notDuePosted = PurchaseInvoice.builder()
                .status(PurchaseInvoiceStatus.POSTED)
                .outstandingAmount(new BigDecimal("500.00"))
                .paymentDueDate(today.plusDays(7))
                .build();
        PurchaseInvoice overdueDraft = PurchaseInvoice.builder()
                .status(PurchaseInvoiceStatus.DRAFT)
                .outstandingAmount(new BigDecimal("900.00"))
                .paymentDueDate(today.minusDays(2))
                .build();

        when(metricRepo.findByOrganizationIdAndActiveTrueOrderByIdAsc(10L)).thenReturn(List.of(def));
        when(purchaseInvoiceRepo.findAll(any(Specification.class)))
                .thenReturn(List.of(overduePosted, settledPosted, notDuePosted, overdueDraft));

        List<CustomMetricValueResponse> evaluated = service.evaluateMetrics(10L);
        assertEquals(1, evaluated.size());
        assertEquals(0, BigDecimal.ONE.compareTo(evaluated.get(0).value()));
    }

    private static void validateEnumValue(String entityType, String value) {
        switch (entityType) {
            case "PURCHASE_ORDER" -> PurchaseOrderStatus.valueOf(value);
            case "SALES_ORDER" -> SalesOrderStatus.valueOf(value);
            case "SALES_INVOICE" -> SalesInvoiceStatus.valueOf(value);
            case "PURCHASE_INVOICE" -> PurchaseInvoiceStatus.valueOf(value);
            case "LEAD" -> LeadStage.valueOf(value);
            case "PRODUCTION_ORDER" -> ProductionOrderStatus.valueOf(value);
            default -> throw new IllegalArgumentException("No status enum mapped for entity: " + entityType);
        }
    }
}
