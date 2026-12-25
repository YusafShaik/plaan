package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.*;
import com.mandren.dto.response.*;
import com.mandren.entity.*;
import com.mandren.repository.*;
import com.mandren.service.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@SpringBootTest
@Transactional
class PurchaseRequisitionAndRfqTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private OrganizationConfigRepository orgConfigRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private WarehouseService warehouseService;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private ApprovalService approvalService;
    @Autowired private PurchaseRequisitionService requisitionService;
    @Autowired private SupplierRfqService rfqService;
    @Autowired private PurchaseOrderService purchaseOrderService;

    @Test
    void prApprovalRfqMatrixAndSplitAwardFlow() {
        String s = UUID.randomUUID().toString().substring(0, 6);
        Organization org = organizationRepository.save(Organization.builder()
                .name("RFQ Org " + s)
                .slug("rfq-org-" + s)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());
        orgConfigRepository.save(OrganizationConfig.builder()
                .organization(org)
                .enabledModules(Set.of("PROCUREMENT", "INVENTORY", "MASTER_DATA"))
                .allowOrgAdminCustomization(true)
                .flowPolicies(OrganizationConfig.FlowPolicies.builder().build())
                .workspaceSettings(OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .defaultGstPercent(18.0)
                        .build())
                .build());

        User approver = userRepository.save(User.builder()
                .organization(org)
                .email("buyer-" + s + "@test.com")
                .passwordHash("hash")
                .fullName("Procurement Lead")
                .role(Role.ROLE_ORG_ADMIN)
                .active(true)
                .build());

        WarehouseResponse wh = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + s, "Central Stores", "BLR", "Plant", true));
        ItemResponse itemA = itemService.createItem(org.getId(), new CreateItemRequest(
                "STL-" + s, "SS304 Sheet", null, "Raw Material", null, null, "kg", "Sheet", true));
        ItemResponse itemB = itemService.createItem(org.getId(), new CreateItemRequest(
                "COP-" + s, "Copper Busbar", null, "Raw Material", null, null, "kg", "Busbar", true));

        SupplierResponse sup1 = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Alpha Metals " + s, null, null, null, null, null, true));
        SupplierResponse sup2 = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Beta Alloys " + s, null, null, null, null, null, true));
        SupplierResponse sup3 = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                null, "Gamma Trading " + s, null, null, null, null, null, true));

        // 1. Configure Approval rule for PURCHASE_REQUISITION
        approvalService.createRule(org.getId(), new SaveApprovalRuleRequest(
                ApprovalEntityType.PURCHASE_REQUISITION,
                "All PR Approval",
                null, "ALWAYS", null, true, 10,
                List.of(new SaveApprovalRuleRequest.StepRequest(
                        "Manager Signoff", "ROLE", Role.ROLE_ORG_ADMIN, null))
        ), true);

        // 2. Raise PR and submit -> goes PENDING_APPROVAL and blocks premature RFQ creation
        PurchaseRequisitionResponse pr = requisitionService.create(org.getId(), new CreatePurchaseRequisitionRequest(
                "Machining",
                LocalDate.now().plusDays(14),
                wh.id(),
                "Monthly material restock",
                List.of(
                        new CreatePurchaseRequisitionRequest.PurchaseRequisitionItemRequest(
                                itemA.id(), new BigDecimal("10.000"), new BigDecimal("120.00"), null),
                        new CreatePurchaseRequisitionRequest.PurchaseRequisitionItemRequest(
                                itemB.id(), new BigDecimal("20.000"), new BigDecimal("50.00"), null)
                )
        ), "shop-supervisor");
        Assertions.assertEquals(PurchaseRequisitionStatus.DRAFT, pr.status());

        PurchaseRequisitionResponse pendingPr = requisitionService.submitForApproval(org.getId(), pr.id());
        Assertions.assertEquals(PurchaseRequisitionStatus.PENDING_APPROVAL, pendingPr.status());

        Long pendingPrId = pendingPr.id();
        Assertions.assertThrows(IllegalStateException.class, () ->
                rfqService.createFromRequisition(org.getId(), new CreateRfqRequest(
                        pendingPrId, "Premature RFQ", null, null, List.of(sup1.id(), sup2.id(), sup3.id()))));

        // 3. Approve PR via Approvals engine
        List<ApprovalRequestResponse> inbox = approvalService.getRequests(
                org.getId(), ApprovalRequestStatus.PENDING, ApprovalEntityType.PURCHASE_REQUISITION);
        Assertions.assertEquals(1, inbox.size());
        approvalService.approveStep(org.getId(), approver.getId(), Role.ROLE_ORG_ADMIN, inbox.get(0).id(), "Approved for sourcing");

        PurchaseRequisitionResponse approvedPr = requisitionService.getById(org.getId(), pr.id());
        Assertions.assertEquals(PurchaseRequisitionStatus.APPROVED, approvedPr.status());

        // 4. Create RFQ inviting 3 suppliers + export PDF
        SupplierRfqResponse rfq = rfqService.createFromRequisition(org.getId(), new CreateRfqRequest(
                approvedPr.id(),
                "Monthly Metals Sourcing",
                LocalDate.now().plusDays(5),
                "Quote FOB factory",
                List.of(sup1.id(), sup2.id(), sup3.id())));
        Assertions.assertEquals(3, rfq.vendors().size());
        Assertions.assertEquals(PurchaseRequisitionStatus.RFQ_SENT,
                requisitionService.getById(org.getId(), pr.id()).status());

        byte[] pdf = rfqService.generateRfqPdf(org.getId(), rfq.id(), sup1.id());
        Assertions.assertTrue(new String(pdf, 0, 5, StandardCharsets.US_ASCII).startsWith("%PDF-"));

        // 5. Record 3 supplier quotes:
        // sup1: cheapest on itemA (10*100 + 18% GST = 1180.00, 10d lead); costlier on itemB (60)
        // sup2: fastest on itemA (10*120 + 18% GST = 1416.00, 3d lead); cheapest on itemB (20*40 + 18% GST = 944.00, 5d lead)
        // sup3: costliest on both
        rfqService.recordQuote(org.getId(), rfq.id(), new RecordSupplierQuoteRequest(
                sup1.id(), "SQ-A1", LocalDate.now().plusDays(15), "Net 30", null,
                List.of(
                        new RecordSupplierQuoteRequest.QuoteLineRequest(
                                itemA.id(), null, new BigDecimal("10.000"), new BigDecimal("100.00"),
                                new BigDecimal("18.00"), BigDecimal.ZERO, 10, null),
                        new RecordSupplierQuoteRequest.QuoteLineRequest(
                                itemB.id(), null, new BigDecimal("20.000"), new BigDecimal("60.00"),
                                new BigDecimal("18.00"), BigDecimal.ZERO, 12, null)
                )));

        rfqService.recordQuote(org.getId(), rfq.id(), new RecordSupplierQuoteRequest(
                sup2.id(), "SQ-B1", LocalDate.now().plusDays(15), "Net 45", null,
                List.of(
                        new RecordSupplierQuoteRequest.QuoteLineRequest(
                                itemA.id(), null, new BigDecimal("10.000"), new BigDecimal("120.00"),
                                new BigDecimal("18.00"), BigDecimal.ZERO, 3, null),
                        new RecordSupplierQuoteRequest.QuoteLineRequest(
                                itemB.id(), null, new BigDecimal("20.000"), new BigDecimal("40.00"),
                                new BigDecimal("18.00"), BigDecimal.ZERO, 5, null)
                )));

        rfqService.recordQuote(org.getId(), rfq.id(), new RecordSupplierQuoteRequest(
                sup3.id(), "SQ-G1", LocalDate.now().plusDays(15), "Advance", null,
                List.of(
                        new RecordSupplierQuoteRequest.QuoteLineRequest(
                                itemA.id(), null, new BigDecimal("10.000"), new BigDecimal("150.00"),
                                new BigDecimal("18.00"), new BigDecimal("100.00"), 8, null),
                        new RecordSupplierQuoteRequest.QuoteLineRequest(
                                itemB.id(), null, new BigDecimal("20.000"), new BigDecimal("75.00"),
                                new BigDecimal("18.00"), BigDecimal.ZERO, 9, null)
                )));

        // 6. Verify Comparison Matrix highlights lowest cost & fastest lead accurately
        RfqComparisonMatrixResponse matrix = rfqService.getComparisonMatrix(org.getId(), rfq.id());
        Assertions.assertEquals(3, matrix.suppliers().size());
        Map<Long, RfqComparisonMatrixResponse.ItemComparisonRow> rowByItem = matrix.rows().stream()
                .collect(Collectors.toMap(RfqComparisonMatrixResponse.ItemComparisonRow::itemId, Function.identity()));

        RfqComparisonMatrixResponse.ItemComparisonRow rowA = rowByItem.get(itemA.id());
        RfqComparisonMatrixResponse.ItemComparisonRow rowB = rowByItem.get(itemB.id());

        RfqComparisonMatrixResponse.QuoteCell winA = rowA.cells().stream()
                .filter(c -> c.supplierId().equals(sup1.id())).findFirst().orElseThrow();
        Assertions.assertTrue(winA.lowestCost());
        Assertions.assertFalse(winA.fastestLead());
        Assertions.assertEquals(0, new BigDecimal("1180.00").compareTo(winA.landedTotal()));

        RfqComparisonMatrixResponse.QuoteCell fastA = rowA.cells().stream()
                .filter(c -> c.supplierId().equals(sup2.id())).findFirst().orElseThrow();
        Assertions.assertTrue(fastA.fastestLead());

        RfqComparisonMatrixResponse.QuoteCell winB = rowB.cells().stream()
                .filter(c -> c.supplierId().equals(sup2.id())).findFirst().orElseThrow();
        Assertions.assertTrue(winB.lowestCost());
        Assertions.assertTrue(winB.fastestLead());
        Assertions.assertEquals(0, new BigDecimal("944.00").compareTo(winB.landedTotal()));

        // 7. Split award: itemA -> sup1, itemB -> sup2 -> generates 2 linked Draft POs and marks PR ORDERED
        List<PurchaseOrderResponse> awardedPos = rfqService.awardLines(
                org.getId(), rfq.id(), new AwardRfqLinesRequest(null, List.of(winA.quoteItemId(), winB.quoteItemId())));
        Assertions.assertEquals(2, awardedPos.size());

        for (PurchaseOrderResponse po : awardedPos) {
            Assertions.assertEquals(PurchaseOrderStatus.DRAFT, po.status());
            Assertions.assertEquals(pr.id(), po.purchaseRequisitionId());
            Assertions.assertEquals(rfq.id(), po.rfqId());
            Assertions.assertEquals(1, po.items().size());
        }

        PurchaseRequisitionResponse finalPr = requisitionService.getById(org.getId(), pr.id());
        Assertions.assertEquals(PurchaseRequisitionStatus.ORDERED, finalPr.status());

        RfqComparisonMatrixResponse matrixAfter = rfqService.getComparisonMatrix(org.getId(), rfq.id());
        Assertions.assertTrue(matrixAfter.rows().stream()
                .flatMap(r -> r.cells().stream())
                .filter(c -> c.quoteItemId().equals(winA.quoteItemId()) || c.quoteItemId().equals(winB.quoteItemId()))
                .allMatch(c -> c.awarded() && c.purchaseOrderId() != null));
    }
}
