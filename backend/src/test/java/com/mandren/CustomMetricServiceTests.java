package com.mandren;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;
import com.mandren.dto.response.CustomMetricValueResponse;
import com.mandren.entity.CustomMetricDefinition;
import com.mandren.entity.PurchaseInvoice;
import com.mandren.entity.PurchaseInvoiceStatus;
import com.mandren.repository.CustomMetricDefinitionRepository;
import com.mandren.repository.CustomerRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.LeadRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.PurchaseInvoiceRepository;
import com.mandren.repository.PurchaseOrderRepository;
import com.mandren.repository.SalesInvoiceRepository;
import com.mandren.repository.SalesOrderRepository;
import com.mandren.service.OrganizationConfigService;
import com.mandren.service.impl.CustomMetricServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CustomMetricServiceTests {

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
    @SuppressWarnings("unchecked")
    void overdueApCountsOnlyOverduePostedPurchaseInvoicesWithBalance() {
        CustomMetricServiceImpl service = new CustomMetricServiceImpl(
                metricRepo, orgRepo, orgConfigService, leadRepo, salesOrderRepo,
                purchaseOrderRepo, purchaseInvoiceRepo, salesInvoiceRepo, customerRepo, itemRepo
        );

        CustomMetricDefinition def = CustomMetricDefinition.builder()
                .name("Overdue AP")
                .module("FINANCE")
                .entityType("PURCHASE_INVOICE")
                .aggregation("COUNT")
                .filterField("overdue")
                .filterOperator("EQ")
                .filterValue("true")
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

}
