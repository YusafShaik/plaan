package com.mandren;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateCustomerRequest;
import com.mandren.dto.request.CreateDispatchOrderRequest;
import com.mandren.dto.request.CreateGoodsReceiptRequest;
import com.mandren.dto.request.CreateInspectionTemplateRequest;
import com.mandren.dto.request.CreateItemRequest;
import com.mandren.dto.request.CreatePurchaseOrderRequest;
import com.mandren.dto.request.CreateSalesInvoiceRequest;
import com.mandren.dto.request.CreateSalesOrderRequest;
import com.mandren.dto.request.CreateSupplierRequest;
import com.mandren.dto.request.CreateWarehouseRequest;
import com.mandren.dto.request.DispatchOrderItemRequest;
import com.mandren.dto.request.GoodsReceiptItemRequest;
import com.mandren.dto.request.InspectionTemplateParameterRequest;
import com.mandren.dto.request.PurchaseOrderItemRequest;
import com.mandren.dto.request.SalesOrderItemRequest;
import com.mandren.dto.request.SaveApprovalRuleRequest;
import com.mandren.dto.request.SaveCustomFieldRequest;
import com.mandren.dto.request.SaveCustomMetricRequest;
import com.mandren.dto.request.SaveOrgRoleRequest;
import com.mandren.dto.request.SaveOrgUserRequest;
import com.mandren.dto.request.UpdateCustomerCreditRequest;
import com.mandren.dto.request.UpdateOrganizationConfigRequest;
import com.mandren.dto.response.ApprovalRequestResponse;
import com.mandren.dto.response.CustomerCreditSummaryResponse;
import com.mandren.dto.response.CustomerInterestChargeResponse;
import com.mandren.dto.response.CustomerResponse;
import com.mandren.dto.response.CustomMetricValueResponse;
import com.mandren.dto.response.DispatchOrderResponse;
import com.mandren.dto.response.GoodsReceiptResponse;
import com.mandren.dto.response.ItemResponse;
import com.mandren.dto.response.OrganizationConfigResponse;
import com.mandren.dto.response.OrgRoleResponse;
import com.mandren.dto.response.OrgUserResponse;
import com.mandren.dto.response.PurchaseOrderResponse;
import com.mandren.dto.response.SalesInvoiceResponse;
import com.mandren.dto.response.SalesOrderResponse;
import com.mandren.dto.response.SupplierResponse;
import com.mandren.dto.response.WarehouseResponse;
import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRequestStatus;
import com.mandren.entity.ApprovalState;
import com.mandren.entity.DispatchOrderStatus;
import com.mandren.entity.GoodsReceiptStatus;
import com.mandren.entity.InspectionType;
import com.mandren.entity.Organization;
import com.mandren.entity.PurchaseOrderStatus;
import com.mandren.entity.Role;
import com.mandren.entity.SalesInvoiceStatus;
import com.mandren.entity.SalesOrderStatus;
import com.mandren.entity.User;
import com.mandren.repository.IncomingInspectionRepository;
import com.mandren.repository.ItemRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.UserRepository;
import com.mandren.service.ApprovalService;
import com.mandren.service.CustomerCreditService;
import com.mandren.service.CustomerService;
import com.mandren.service.CustomFieldService;
import com.mandren.service.CustomMetricService;
import com.mandren.service.DispatchOrderService;
import com.mandren.service.GoodsReceiptService;
import com.mandren.service.InspectionTemplateService;
import com.mandren.service.ItemService;
import com.mandren.service.OrgTeamService;
import com.mandren.service.OrganizationConfigService;
import com.mandren.service.PurchaseOrderService;
import com.mandren.service.SalesInvoiceService;
import com.mandren.service.SalesOrderService;
import com.mandren.service.SupplierService;
import com.mandren.service.WarehouseService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SpringBootTest
@Transactional
public class PlatformConfigAndWorkflowTests {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private OrganizationConfigService organizationConfigService;
    @Autowired private OrgTeamService orgTeamService;
    @Autowired private ApprovalService approvalService;
    @Autowired private CustomerCreditService customerCreditService;
    @Autowired private CustomFieldService customFieldService;
    @Autowired private CustomMetricService customMetricService;
    @Autowired private ItemService itemService;
    @Autowired private SupplierService supplierService;
    @Autowired private WarehouseService warehouseService;
    @Autowired private CustomerService customerService;
    @Autowired private PurchaseOrderService purchaseOrderService;
    @Autowired private GoodsReceiptService goodsReceiptService;
    @Autowired private SalesOrderService salesOrderService;
    @Autowired private DispatchOrderService dispatchOrderService;
    @Autowired private SalesInvoiceService salesInvoiceService;
    @Autowired private InspectionTemplateService inspectionTemplateService;
    @Autowired private IncomingInspectionRepository incomingInspectionRepository;
    @Autowired private ItemRepository itemRepository;

    private Organization org;
    private User managerUser;
    private User adminUser;
    private WarehouseResponse warehouse;
    private SupplierResponse supplier;
    private ItemResponse item;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        org = organizationRepository.save(Organization.builder()
                .name("Pesticide Co " + suffix)
                .slug("pest-" + suffix)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());

        managerUser = userRepository.save(User.builder()
                .organization(org)
                .email("mgr-" + suffix + "@mandren.com")
                .passwordHash("hash")
                .fullName("Manager User")
                .role(Role.ROLE_USER)
                .active(true)
                .build());

        adminUser = userRepository.save(User.builder()
                .organization(org)
                .email("admin-" + suffix + "@mandren.com")
                .passwordHash("hash")
                .fullName("Org Admin")
                .role(Role.ROLE_ORG_ADMIN)
                .active(true)
                .build());

        warehouse = warehouseService.createWarehouse(org.getId(), new CreateWarehouseRequest(
                "WH-" + suffix, "Main Godown", "Block A", null, true
        ));
        supplier = supplierService.createSupplier(org.getId(), new CreateSupplierRequest(
                "SUP-" + suffix, "Agro Chem", "Raj", "+91 90000 10001", null, null, null, true
        ));
        item = itemService.createItem(org.getId(), new CreateItemRequest(
                "ITM-" + suffix, "Neem Bio-Spray 1L", null, "Agro Inputs", null, null, "LTR", null, true
        ));
    }

    @Test
    void shouldApplyPresetsAndRespectOrgAdminDelegationAndQcPolicy() {
        OrganizationConfigResponse cfg = organizationConfigService.applyPreset(
                org.getId(), "AGRI_DISTRIBUTOR", false);

        Assertions.assertEquals("AGRI_DISTRIBUTOR", cfg.flowPreset());
        Assertions.assertFalse(cfg.allowOrgAdminCustomization());
        Assertions.assertFalse(organizationConfigService.isModuleEnabled(org.getId(), "MANUFACTURING"));
        Assertions.assertTrue(organizationConfigService.isModuleEnabled(org.getId(), "INVENTORY"));
        Assertions.assertFalse(cfg.flowPolicies().isIncomingQcRequired());

        // Org Admin cannot customize when allowOrgAdminCustomization=false
        Assertions.assertThrows(AccessDeniedException.class, () ->
                organizationConfigService.updateConfig(
                        org.getId(),
                        new UpdateOrganizationConfigRequest("CUSTOM", null, null, null, null, null),
                        false));

        // Platform Admin unlocks delegation for Org Admin
        organizationConfigService.updateConfig(
                org.getId(),
                new UpdateOrganizationConfigRequest(null, true, null, null, null, null),
                true);
        OrganizationConfigResponse updated = organizationConfigService.updateConfig(
                org.getId(),
                new UpdateOrganizationConfigRequest("RETAIL_GROCERY", null, null, null, null, null),
                false);
        Assertions.assertEquals("RETAIL_GROCERY", updated.flowPreset());

        // Even with an active inspection template, GRN skips QC hold when incomingQcRequired=false
        inspectionTemplateService.create(org.getId(), new CreateInspectionTemplateRequest(
                null, "Incoming Seal Check", item.id(), InspectionType.INCOMING, "Check seal", true,
                List.of(new InspectionTemplateParameterRequest("Seal intact", "PASS"))
        ));
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(), new CreatePurchaseOrderRequest(
                null, supplier.id(), warehouse.id(), LocalDate.now(), null, null, PurchaseOrderStatus.ISSUED,
                List.of(new PurchaseOrderItemRequest(item.id(), new BigDecimal("20"), new BigDecimal("100")))
        ));
        PurchaseOrderResponse poDetails = purchaseOrderService.getPurchaseOrderById(org.getId(), po.id());
        GoodsReceiptResponse grn = goodsReceiptService.createGoodsReceipt(org.getId(), new CreateGoodsReceiptRequest(
                null, po.id(), LocalDate.now(), null, null, GoodsReceiptStatus.POSTED,
                List.of(new GoodsReceiptItemRequest(poDetails.items().get(0).id(), item.id(), new BigDecimal("20")))
        ));
        Assertions.assertEquals(GoodsReceiptStatus.POSTED, grn.status());
        Assertions.assertEquals(0, incomingInspectionRepository.findAll().stream()
                .filter(i -> i.getOrganization().getId().equals(org.getId()))
                .count());
    }

    @Test
    void shouldRunMultiLevelApprovalForPoAndItem() {
        // 2-tier PO approval for totalAmount > 5000
        approvalService.createRule(org.getId(), new SaveApprovalRuleRequest(
                ApprovalEntityType.PURCHASE_ORDER,
                "High value PO approval",
                "totalAmount",
                "GT",
                "5000",
                true,
                1,
                List.of(
                        new SaveApprovalRuleRequest.StepRequest("Manager review", "USER", null, managerUser.getId()),
                        new SaveApprovalRuleRequest.StepRequest("Org Admin signoff", "ROLE", Role.ROLE_ORG_ADMIN, null)
                )
        ), true);

        // Item approval rule (ALWAYS)
        approvalService.createRule(org.getId(), new SaveApprovalRuleRequest(
                ApprovalEntityType.ITEM,
                "New SKU approval",
                null,
                "ALWAYS",
                null,
                true,
                1,
                List.of(new SaveApprovalRuleRequest.StepRequest("Catalog review", "ROLE", Role.ROLE_ORG_ADMIN, null))
        ), true);

        // New item enters PENDING_APPROVAL and inactive
        ItemResponse pendingItem = itemService.createItem(org.getId(), new CreateItemRequest(
                "NEW-SKU-1", "Bio-Fertilizer 5kg", null, "Agro Inputs", null, null, "BAG", null, true
        ));
        Assertions.assertFalse(pendingItem.active());
        Assertions.assertEquals(ApprovalState.PENDING_APPROVAL, pendingItem.approvalState());

        // PO > 5000 goes PENDING_APPROVAL instead of ISSUED
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(), new CreatePurchaseOrderRequest(
                null, supplier.id(), warehouse.id(), LocalDate.now(), null, null, PurchaseOrderStatus.ISSUED,
                List.of(new PurchaseOrderItemRequest(item.id(), new BigDecimal("100"), new BigDecimal("100")))
        ));
        Assertions.assertEquals(PurchaseOrderStatus.DRAFT, po.status());
        Assertions.assertEquals(ApprovalState.PENDING_APPROVAL, po.approvalState());

        // Manager inbox sees PO step 1; Org Admin sees Item approval
        List<ApprovalRequestResponse> mgrInbox = approvalService.getInbox(org.getId(), managerUser.getId(), Role.ROLE_USER);
        ApprovalRequestResponse poReq = mgrInbox.stream()
                .filter(r -> r.entityType() == ApprovalEntityType.PURCHASE_ORDER && r.entityId().equals(po.id()))
                .findFirst().orElseThrow();

        // Step 1 by manager
        ApprovalRequestResponse afterStep1 = approvalService.approveStep(
                org.getId(), managerUser.getId(), Role.ROLE_USER, poReq.id(), "Looks good");
        Assertions.assertEquals(ApprovalRequestStatus.PENDING, afterStep1.status());
        Assertions.assertEquals(2, afterStep1.currentStepOrder());

        // Step 2 by Org Admin -> finalizes PO to ISSUED
        ApprovalRequestResponse afterStep2 = approvalService.approveStep(
                org.getId(), adminUser.getId(), Role.ROLE_ORG_ADMIN, poReq.id(), "Approved");
        Assertions.assertEquals(ApprovalRequestStatus.APPROVED, afterStep2.status());
        Assertions.assertEquals(PurchaseOrderStatus.ISSUED,
                purchaseOrderService.getPurchaseOrderById(org.getId(), po.id()).status());

        // Approve item -> becomes active
        ApprovalRequestResponse itemReq = approvalService.getRequests(org.getId(), ApprovalRequestStatus.PENDING, ApprovalEntityType.ITEM)
                .get(0);
        approvalService.approveStep(org.getId(), adminUser.getId(), Role.ROLE_ORG_ADMIN, itemReq.id(), "Approved");
        Assertions.assertTrue(itemRepository.findByIdAndOrganizationId(pendingItem.id(), org.getId())
                .orElseThrow().isActive());
    }

    @Test
    void shouldEnforceCustomerCreditLimitAndCalculateOverdueInterest() {
        // Stock 50 units first
        PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(org.getId(), new CreatePurchaseOrderRequest(
                null, supplier.id(), warehouse.id(), LocalDate.now().minusDays(45), null, null, PurchaseOrderStatus.ISSUED,
                List.of(new PurchaseOrderItemRequest(item.id(), new BigDecimal("50"), new BigDecimal("100")))
        ));
        PurchaseOrderResponse poDet = purchaseOrderService.getPurchaseOrderById(org.getId(), po.id());
        goodsReceiptService.createGoodsReceipt(org.getId(), new CreateGoodsReceiptRequest(
                null, po.id(), LocalDate.now().minusDays(45), null, null, GoodsReceiptStatus.POSTED,
                List.of(new GoodsReceiptItemRequest(poDet.items().get(0).id(), item.id(), new BigDecimal("50")))
        ));

        CustomerResponse customer = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "Kisan Agro Kendra", "Mahesh", "+91 98111 22222", null,
                null, null, null, true
        ));
        customerCreditService.updateCreditTerms(org.getId(), customer.id(), new UpdateCustomerCreditRequest(
                new BigDecimal("15000.00"), 15, new BigDecimal("18.00"), 5, "BLOCK"
        ));

        // Create & confirm SO1 for 10,000 (within 15,000 limit)
        SalesOrderResponse so1 = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.id(), warehouse.id(), LocalDate.now().minusDays(40), null, null, null, null, null,
                SalesOrderStatus.CONFIRMED,
                List.of(new SalesOrderItemRequest(null, item.id(), new BigDecimal("10"), new BigDecimal("1000")))
        ));

        // SO2 for 6,000 -> total 16,000 > 15,000 -> blocked!
        SalesOrderResponse so2 = salesOrderService.createSalesOrder(org.getId(), new CreateSalesOrderRequest(
                null, customer.id(), warehouse.id(), LocalDate.now(), null, null, null, null, null,
                SalesOrderStatus.DRAFT,
                List.of(new SalesOrderItemRequest(null, item.id(), new BigDecimal("6"), new BigDecimal("1000")))
        ));
        Assertions.assertThrows(IllegalStateException.class, () ->
                salesOrderService.confirmSalesOrder(org.getId(), so2.id()));

        // Dispatch & invoice SO1 with due date 25 days ago
        SalesOrderResponse so1Det = salesOrderService.getSalesOrderById(org.getId(), so1.id());
        DispatchOrderResponse dispatch = dispatchOrderService.createDispatchOrder(org.getId(), new CreateDispatchOrderRequest(
                null, so1.id(), LocalDate.now().minusDays(40), null, null, null, null, null, null, DispatchOrderStatus.POSTED,
                List.of(new DispatchOrderItemRequest(so1Det.items().get(0).id(), item.id(), new BigDecimal("10")))
        ));
        SalesInvoiceResponse inv = salesInvoiceService.createSalesInvoice(org.getId(), new CreateSalesInvoiceRequest(
                null, LocalDate.now().minusDays(40), LocalDate.now().minusDays(25), dispatch.id(), BigDecimal.ZERO, null,
                SalesInvoiceStatus.POSTED
        ));
        Assertions.assertEquals(SalesInvoiceStatus.POSTED, inv.status());

        // Usage should be 10,000 (no double-counting between SO1 & Invoice)
        CustomerCreditSummaryResponse creditSummary = customerCreditService.getCustomerCreditSummary(org.getId(), customer.id());
        Assertions.assertEquals(0, new BigDecimal("10000.00").compareTo(creditSummary.creditUsed()));
        Assertions.assertEquals(0, new BigDecimal("5000.00").compareTo(creditSummary.availableCredit()));

        // Calculate overdue interest (25 days overdue at 18% p.a. on 10,000 = 123.29)
        List<CustomerInterestChargeResponse> charges = customerCreditService.calculateOverdueInterest(
                org.getId(), customer.id(), LocalDate.now(), "Monthly run");
        Assertions.assertEquals(1, charges.size());
        Assertions.assertEquals(25, charges.get(0).overdueDays());
        Assertions.assertEquals(0, new BigDecimal("123.29").compareTo(charges.get(0).interestAmount()));

        customerCreditService.waiveInterestCharge(org.getId(), charges.get(0).id());
        Assertions.assertEquals(0, BigDecimal.ZERO.compareTo(
                customerCreditService.getCustomerCreditSummary(org.getId(), customer.id()).accruedInterest()));
    }

    @Test
    void shouldValidateJsonbCustomFieldsAndEvaluateCustomMetrics() {
        customFieldService.createDefinition(org.getId(), new SaveCustomFieldRequest(
                "CUSTOMER", "agri_license", "Agri License No", "TEXT", null, true, true, true, 1
        ), true);
        customFieldService.createDefinition(org.getId(), new SaveCustomFieldRequest(
                "CUSTOMER", "zone_tier", "Zone Tier", "SELECT", List.of("NORTH", "SOUTH"), false, false, true, 2
        ), true);

        // Missing required custom field fails validation
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                        null, "Missing License Co", "A", "+91 90000 00000", null,
                        null, null, null, true, null, null, null, null, null,
                        null, null, null, Map.of()
                )));

        CustomerResponse c1 = customerService.createCustomer(org.getId(), new CreateCustomerRequest(
                null, "Licensed Agro Co", "B", "+91 90000 00001", null,
                null, null, null, true,
                new BigDecimal("25000"), null, null, null, null,
                null, null, null,
                Map.of("agri_license", "LIC-MH-908", "zone_tier", "SOUTH")
        ));
        Assertions.assertEquals("LIC-MH-908", c1.customFields().get("agri_license"));

        customMetricService.createDefinition(org.getId(), new SaveCustomMetricRequest(
                "South Zone Credit Pool", "FINANCE", "CUSTOMER", "SUM",
                "creditLimit", "custom_fields.zone_tier", "EQ", "SOUTH", "CURRENCY", true
        ), true);

        List<CustomMetricValueResponse> evaluated = customMetricService.evaluateMetrics(org.getId());
        Assertions.assertEquals(1, evaluated.size());
        Assertions.assertEquals(0, new BigDecimal("25000.00").compareTo(evaluated.get(0).value()));
    }

    @Test
    void shouldSupportCustomRolesTeamUsersAndParallelApprovalStages() {
        OrgRoleResponse managerRole = orgTeamService.createRole(org.getId(), new SaveOrgRoleRequest(
                "Purchase Manager", "Approves procurement", "brand",
                List.of("DASHBOARD", "PROCUREMENT", "INVENTORY"), true
        ));
        OrgRoleResponse salesTeamRole = orgTeamService.createRole(org.getId(), new SaveOrgRoleRequest(
                "Sales Team", "Validates stock demand", "emerald",
                List.of("DASHBOARD", "SALES", "CRM"), true
        ));

        OrgUserResponse mgr = orgTeamService.createUser(org.getId(), new SaveOrgUserRequest(
                "Ravi Manager", "ravi-" + org.getId() + "@mandren.com", "secret123",
                Role.ROLE_USER, managerRole.id(), true
        ));
        OrgUserResponse sales = orgTeamService.createUser(org.getId(), new SaveOrgUserRequest(
                "Sana Sales", "sana-" + org.getId() + "@mandren.com", "secret123",
                Role.ROLE_USER, salesTeamRole.id(), true
        ));

        Assertions.assertEquals(List.of("DASHBOARD", "PROCUREMENT", "INVENTORY"), mgr.allowedModules());

        // Stage 1: Manager + Sales Team in PARALLEL (stepOrder = 1)
        // Stage 2: Org Admin sequentially after Stage 1 (stepOrder = 2)
        approvalService.createRule(org.getId(), new SaveApprovalRuleRequest(
                ApprovalEntityType.PURCHASE_ORDER,
                "Custom Named PO Flow",
                "totalAmount",
                "ALWAYS",
                null,
                true,
                1,
                List.of(
                        new SaveApprovalRuleRequest.StepRequest(
                                1, "Manager approval", "ORG_ROLE", null, null, managerRole.id(), null),
                        new SaveApprovalRuleRequest.StepRequest(
                                1, "Sales team approval", "ORG_ROLE", null, null, salesTeamRole.id(), null),
                        new SaveApprovalRuleRequest.StepRequest(
                                2, "Final admin release", "ROLE", Role.ROLE_ORG_ADMIN, null, null, null)
                )
        ), true);

        PurchaseOrderResponse submitted = purchaseOrderService.createPurchaseOrder(org.getId(), new CreatePurchaseOrderRequest(
                null, supplier.id(), warehouse.id(), LocalDate.now(), LocalDate.now().plusDays(5), null, PurchaseOrderStatus.ISSUED,
                List.of(new PurchaseOrderItemRequest(item.id(), new BigDecimal("5"), new BigDecimal("200")))
        ));
        Assertions.assertEquals(ApprovalState.PENDING_APPROVAL, submitted.approvalState());

        // Both Manager and Sales Team see the PO in their inbox simultaneously
        List<ApprovalRequestResponse> mgrInbox = approvalService.getInbox(org.getId(), mgr.id(), Role.ROLE_USER, managerRole.id());
        List<ApprovalRequestResponse> salesInbox = approvalService.getInbox(org.getId(), sales.id(), Role.ROLE_USER, salesTeamRole.id());
        Assertions.assertEquals(1, mgrInbox.size());
        Assertions.assertEquals(1, salesInbox.size());

        Long reqId = mgrInbox.get(0).id();

        // Approve Manager branch only -> request stays PENDING in stage 1 while Sales branch is still PENDING
        ApprovalRequestResponse afterMgr = approvalService.approveStep(
                org.getId(), mgr.id(), Role.ROLE_USER, managerRole.id(), reqId, null, "Mgr ok");
        Assertions.assertEquals(ApprovalRequestStatus.PENDING, afterMgr.status());
        Assertions.assertEquals(1, afterMgr.currentStepOrder());

        // Approve Sales branch -> advances to stage 2 (Org Admin)
        ApprovalRequestResponse afterSales = approvalService.approveStep(
                org.getId(), sales.id(), Role.ROLE_USER, salesTeamRole.id(), reqId, null, "Sales ok");
        Assertions.assertEquals(ApprovalRequestStatus.PENDING, afterSales.status());
        Assertions.assertEquals(2, afterSales.currentStepOrder());

        // Org Admin approves stage 2 -> PO becomes ISSUED / APPROVED
        ApprovalRequestResponse finalReq = approvalService.approveStep(
                org.getId(), adminUser.getId(), Role.ROLE_ORG_ADMIN, null, reqId, null, "Released");
        Assertions.assertEquals(ApprovalRequestStatus.APPROVED, finalReq.status());
        Assertions.assertEquals(PurchaseOrderStatus.ISSUED,
                purchaseOrderService.getPurchaseOrderById(org.getId(), submitted.id()).status());
    }
}
