package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.repository.OrganizationConfigRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@SpringBootTest
@Transactional
class QuotationAndLinkedMoTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private CustomerService customerService;
    @Autowired private BomService bomService;
    @Autowired private QuotationService quotationService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private ProductionOrderService productionOrderService;

    private Organization org;
    private WarehouseResponse warehouse;
    private ItemResponse finishedProduct;
    private ItemResponse rawMaterial;
    private CustomerResponse customer;

    @BeforeEach
    void setUp() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        org = organizationRepository.save(Organization.builder()
                .name("Quote MTO Org " + s)
                .slug("qt-mto-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("SALES", "MANUFACTURING", "INVENTORY", "MASTER_DATA"))
                .workspaceSettings(OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .gstin("29AABCP1234F1Z5")
                        .defaultGstPercent(18.0)
                        .build())
                .build());

        warehouse = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-QT-" + s, "Main Plant", "BLR", "Plant", true));
        finishedProduct = itemService.createItem(org.getId(), new CreateItemRequest(
                "FG-QT-" + s, "Hydraulic Valve", null, "Finished Goods", null, null, "Nos",
                null, null, "8481", new BigDecimal("18.00"), null, "Valve",
                null, null, null, null, true, null));
        rawMaterial = itemService.createItem(org.getId(), new CreateItemRequest(
                "RM-QT-" + s, "Brass Billet", null, "Raw Material", null, null, "kg", "Raw", true));

        customer = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "Larsen Heavy " + s, null, null, null, "Mumbai", "Mumbai", "27AABCL1234F1Z1", true));

        bomService.createBom(org.getId(), CreateBomRequest.builder()
                .bomCode("BOM-VALVE-" + s)
                .productId(finishedProduct.id())
                .outputQuantity(BigDecimal.ONE)
                .items(List.of(BomItemRequest.builder()
                        .materialId(rawMaterial.id())
                        .quantity(new BigDecimal("2.5000"))
                        .build()))
                .saveAndActivate(true)
                .build());
    }

    @Test
    void quoteRevisePdfConvertToSalesOrderAndSpawnLinkedProductionOrder() {
        // 1. Create Quote Rev 1 with line-level GST (18% interstate IGST: 29 -> 27) and 10% discount
        QuotationResponse rev1 = quotationService.createQuotation(org.getId(), new CreateQuotationRequest(
                null,
                customer.id(),
                warehouse.id(),
                LocalDate.now(),
                LocalDate.now().plusDays(15),
                "RFQ-901",
                null,
                null,
                "50% Advance",
                "CNC machined + tested",
                QuotationStatus.DRAFT,
                List.of(new QuotationItemRequest(
                        finishedProduct.id(),
                        new BigDecimal("10.000"),
                        new BigDecimal("1000.00"),
                        new BigDecimal("10.00"),
                        null,
                        new BigDecimal("18.00"),
                        "8481"
                ))
        ));
        Assertions.assertEquals(1, rev1.revisionNumber());
        Assertions.assertEquals(QuotationStatus.DRAFT, rev1.status());
        // Gross = 10,000, Disc 10% = 1,000 -> Taxable = 9,000, IGST 18% = 1,620 -> Total = 10,620.00
        Assertions.assertEquals(0, new BigDecimal("9000.00").compareTo(rev1.subtotal()));
        Assertions.assertEquals(0, new BigDecimal("1620.00").compareTo(rev1.igstAmount()));
        Assertions.assertEquals(0, new BigDecimal("10620.00").compareTo(rev1.totalAmount()));

        // 2. Revise Rev 1 -> Rev 2 (Rev 1 becomes REVISED)
        QuotationResponse rev2 = quotationService.createRevision(org.getId(), rev1.id());
        Assertions.assertEquals(2, rev2.revisionNumber());
        Assertions.assertEquals(rev1.quoteNumber(), rev2.quoteNumber());
        Assertions.assertEquals(rev1.id(), rev2.parentQuotationId());
        Assertions.assertEquals(QuotationStatus.DRAFT, rev2.status());
        Assertions.assertEquals(QuotationStatus.REVISED, quotationService.getQuotationById(org.getId(), rev1.id()).status());

        // 3. Accept Rev 2 and generate PDF
        rev2 = quotationService.updateStatus(org.getId(), rev2.id(), QuotationStatus.ACCEPTED);
        Assertions.assertEquals(QuotationStatus.ACCEPTED, rev2.status());
        byte[] pdf = quotationService.generateQuotationPdf(org.getId(), rev2.id());
        Assertions.assertTrue(pdf.length > 200);
        Assertions.assertTrue(new String(pdf, 0, 5, StandardCharsets.US_ASCII).startsWith("%PDF-"));

        // 4. Convert Rev 2 -> Confirmed Sales Order
        SalesOrderResponse so = quotationService.convertToSalesOrder(org.getId(), rev2.id(), null);
        Assertions.assertEquals(SalesOrderStatus.CONFIRMED, so.status());
        Assertions.assertEquals(0, new BigDecimal("10620.00").compareTo(so.totalAmount()));
        QuotationResponse postConvert = quotationService.getQuotationById(org.getId(), rev2.id());
        Assertions.assertEquals(QuotationStatus.CONVERTED, postConvert.status());
        Assertions.assertEquals(so.id(), postConvert.convertedSalesOrderId());

        // 5. Spawn linked MTO Production Order from SO line
        SalesOrderItemResponse soLine = so.items().get(0);
        Assertions.assertTrue(soLine.hasActiveBom());
        ProductionOrderResponse mo = productionOrderService.createLinkedMtoProductionOrder(
                org.getId(), so.id(), soLine.id(),
                new CreateMtoProductionOrderRequest(null, null, null, null, null, null, true)
        );
        Assertions.assertEquals(so.id(), mo.getSalesOrderId());
        Assertions.assertEquals(so.orderNumber(), mo.getSalesOrderNumber());
        Assertions.assertEquals(soLine.id(), mo.getSalesOrderItemId());
        Assertions.assertEquals(0, new BigDecimal("10.000").compareTo(mo.getProductionQuantity()));
        Assertions.assertEquals(ProductionOrderStatus.RELEASED, mo.getStatus());

        // 6. Sales Order detail exposes linked Production Order summary
        SalesOrderResponse refreshedSo = salesOrderService.getSalesOrderById(org.getId(), so.id());
        List<LinkedProductionOrderSummary> linkedMos = refreshedSo.items().get(0).linkedProductionOrders();
        Assertions.assertEquals(1, linkedMos.size());
        Assertions.assertEquals(mo.getOrderNumber(), linkedMos.get(0).orderNumber());
        Assertions.assertEquals(ProductionOrderStatus.RELEASED, linkedMos.get(0).status());
    }
}
