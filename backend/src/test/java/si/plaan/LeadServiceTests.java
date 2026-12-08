package si.plaan;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.ConvertLeadRequest;
import si.plaan.dto.request.CreateCustomerRequest;
import si.plaan.dto.request.CreateItemRequest;
import si.plaan.dto.request.CreateLeadActivityRequest;
import si.plaan.dto.request.CreateWarehouseRequest;
import si.plaan.dto.request.LeadItemRequest;
import si.plaan.dto.request.SalesOrderItemRequest;
import si.plaan.dto.request.SaveLeadRequest;
import si.plaan.dto.request.UpdateLeadStageRequest;
import si.plaan.dto.response.CustomerResponse;
import si.plaan.dto.response.ItemResponse;
import si.plaan.dto.response.LeadResponse;
import si.plaan.dto.response.LeadSummaryResponse;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.SalesOrderResponse;
import si.plaan.dto.response.WarehouseResponse;
import si.plaan.entity.LeadActivityType;
import si.plaan.entity.LeadSource;
import si.plaan.entity.LeadStage;
import si.plaan.entity.Organization;
import si.plaan.entity.Role;
import si.plaan.entity.SalesOrderStatus;
import si.plaan.entity.User;
import si.plaan.exception.ResourceNotFoundException;
import si.plaan.repository.CustomerRepository;
import si.plaan.repository.OrganizationRepository;
import si.plaan.repository.SalesOrderRepository;
import si.plaan.repository.UserRepository;
import si.plaan.service.CustomerService;
import si.plaan.service.ItemService;
import si.plaan.service.LeadService;
import si.plaan.service.SalesOrderService;
import si.plaan.service.WarehouseService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
public class LeadServiceTests {

    @Autowired
    private LeadService leadService;

    @Autowired
    private CustomerService customerService;

    @Autowired
    private SalesOrderService salesOrderService;

    @Autowired
    private WarehouseService warehouseService;

    @Autowired
    private ItemService itemService;

    @Autowired
    private OrganizationRepository organizationRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private SalesOrderRepository salesOrderRepository;

    private Organization orgA;
    private Organization orgB;
    private User userA;
    private User userB;
    private WarehouseResponse warehouseA;
    private ItemResponse itemA;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        orgA = organizationRepository.save(Organization.builder()
                .name("CRM Org A")
                .slug("crm-a-" + suffix)
                .country("India")
                .baseCurrency("INR — Indian Rupee")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());

        orgB = organizationRepository.save(Organization.builder()
                .name("CRM Org B")
                .slug("crm-b-" + suffix)
                .country("India")
                .baseCurrency("INR")
                .timeZone("Asia/Kolkata")
                .active(true)
                .build());

        userA = userRepository.save(User.builder()
                .organization(orgA)
                .email("rep-a-" + suffix + "@plaan.io")
                .passwordHash("hash")
                .fullName("Rep A")
                .role(Role.ROLE_USER)
                .active(true)
                .build());

        userB = userRepository.save(User.builder()
                .organization(orgB)
                .email("rep-b-" + suffix + "@plaan.io")
                .passwordHash("hash")
                .fullName("Rep B")
                .role(Role.ROLE_USER)
                .active(true)
                .build());

        warehouseA = warehouseService.createWarehouse(orgA.getId(), new CreateWarehouseRequest(
                "WH-" + suffix, "Main Dispatch", "Area 1", null, true
        ));

        itemA = itemService.createItem(orgA.getId(), new CreateItemRequest(
                "ITM-" + suffix, "Industrial Frame", null, "Finished Goods", null, null, "PCS", null, true
        ));
    }

    @Test
    void shouldAutoSequenceLeadCodesAndIsolateTenants() {
        LeadResponse l1 = leadService.createLead(orgA.getId(), userA.getId(), new SaveLeadRequest(
                null, "Alpha Steel", "Asha", "+91 90000 00001", null, null,
                null, null, LeadSource.INBOUND, null, new BigDecimal("100000"),
                LocalDate.now().plusDays(10), LocalDate.now(), "Call back", "Interested in bulk",
                List.of(new LeadItemRequest(null, itemA.id(), null, new BigDecimal("10"), new BigDecimal("2500"))),
                null
        ));
        LeadResponse l2 = leadService.createLead(orgA.getId(), userA.getId(), new SaveLeadRequest(
                null, "Beta Tubes", "Bala", null, "bala@betatubes.in", null,
                null, null, LeadSource.WEBSITE, null, new BigDecimal("50000"),
                null, LocalDate.now().minusDays(1), null, null, null, null
        ));

        Assertions.assertEquals("LD-001", l1.leadCode());
        Assertions.assertEquals("LD-002", l2.leadCode());
        Assertions.assertEquals(1, l1.items().size());
        Assertions.assertEquals("Industrial Frame", l1.items().get(0).itemDescription());

        // Tenant B cannot see Org A lead and gets its own LD-001
        Assertions.assertThrows(ResourceNotFoundException.class,
                () -> leadService.getLeadById(orgB.getId(), l1.id()));

        LeadResponse b1 = leadService.createLead(orgB.getId(), userB.getId(), new SaveLeadRequest(
                null, "Gamma Works", "Gita", "+91 90000 00002", null, null,
                null, null, LeadSource.REFERRAL, null, null, null, null, null, null, null, null
        ));
        Assertions.assertEquals("LD-001", b1.leadCode());

        PageResponse<LeadResponse> overduePage = leadService.getLeads(
                orgA.getId(), null, null, userA.getId(), "OVERDUE", PageRequest.of(0, 10));
        Assertions.assertEquals(1, overduePage.totalElements());
        Assertions.assertEquals("LD-002", overduePage.content().get(0).leadCode());

        LeadSummaryResponse summary = leadService.getSummary(orgA.getId(), userA.getId());
        Assertions.assertEquals(2, summary.openLeads());
        Assertions.assertEquals(2, summary.dueTodayOrOverdue());
        Assertions.assertEquals(1, summary.overdueFollowUps());
        Assertions.assertEquals(0, new BigDecimal("150000.00").compareTo(summary.openPipelineValue()));
    }

    @Test
    void shouldEnforceStageGuardsAndReopenAndActivitySync() {
        LeadResponse created = leadService.createLead(orgA.getId(), userA.getId(), new SaveLeadRequest(
                null, "Delta Motors", "Dev", "+91 91111 11111", null, null,
                null, null, LeadSource.TRADE_SHOW, null, new BigDecimal("80000"),
                null, LocalDate.now().plusDays(2), null, null, null, null
        ));

        // Direct WON via updateStage is blocked
        Assertions.assertThrows(IllegalStateException.class, () ->
                leadService.updateStage(orgA.getId(), userA.getId(), created.id(),
                        new UpdateLeadStageRequest(LeadStage.WON, null, null, created.version())));

        // LOST requires reason
        Assertions.assertThrows(IllegalArgumentException.class, () ->
                leadService.updateStage(orgA.getId(), userA.getId(), created.id(),
                        new UpdateLeadStageRequest(LeadStage.LOST, "  ", null, created.version())));

        // Activity updates nextFollowUpDate
        LocalDate nextDate = LocalDate.now().plusDays(5);
        LeadResponse afterActivity = leadService.addActivity(orgA.getId(), userA.getId(), created.id(),
                new CreateLeadActivityRequest(LeadActivityType.CALL, "Spoke with buyer, send sample next week", nextDate, "Ship sample"));
        Assertions.assertEquals(nextDate, afterActivity.nextFollowUpDate());
        Assertions.assertEquals("Ship sample", afterActivity.nextActionNote());
        Assertions.assertEquals(2, afterActivity.activities().size());

        // Mark LOST then reject non-QUALIFIED move, then reopen
        LeadResponse lost = leadService.updateStage(orgA.getId(), userA.getId(), created.id(),
                new UpdateLeadStageRequest(LeadStage.LOST, "Price", "Competitor 10% lower", afterActivity.version()));
        Assertions.assertEquals(LeadStage.LOST, lost.stage());
        Assertions.assertNull(lost.nextFollowUpDate());

        Assertions.assertThrows(IllegalStateException.class, () ->
                leadService.updateStage(orgA.getId(), userA.getId(), created.id(),
                        new UpdateLeadStageRequest(LeadStage.PROPOSAL, null, null, lost.version())));

        LeadResponse reopened = leadService.reopenLead(orgA.getId(), userA.getId(), created.id());
        Assertions.assertEquals(LeadStage.QUALIFIED, reopened.stage());
        Assertions.assertNull(reopened.lostReason());
    }

    @Test
    void shouldRejectStaleOptimisticVersion() {
        LeadResponse created = leadService.createLead(orgA.getId(), userA.getId(), new SaveLeadRequest(
                null, "Epsilon Corp", "Esha", "+91 92222 22222", null, null,
                null, null, null, null, null, null, null, null, null, null, null
        ));
        LeadResponse updated = leadService.updateLead(orgA.getId(), created.id(), new SaveLeadRequest(
                null, "Epsilon Corp Ltd", "Esha", "+91 92222 22222", null, null,
                null, null, null, null, null, null, null, null, null, null, created.version()
        ));
        Assertions.assertNotEquals(created.version(), updated.version());

        Assertions.assertThrows(ObjectOptimisticLockingFailureException.class, () ->
                leadService.updateLead(orgA.getId(), created.id(), new SaveLeadRequest(
                        null, "Stale Write", "Esha", "+91 92222 22222", null, null,
                        null, null, null, null, null, null, null, null, null, null, created.version()
                )));
    }

    @Test
    void shouldConvertLeadToNewCustomerAndDraftSalesOrderAndPreventDoubleConvert() {
        LeadResponse lead = leadService.createLead(orgA.getId(), userA.getId(), new SaveLeadRequest(
                null, "Zenith Fabrication", "Zoya", "+91 93333 33333", "zoya@zenithfab.in",
                "29AAACZ1234F1Z1", "10 Industrial Estate", "10 Industrial Estate",
                LeadSource.INBOUND, null, new BigDecimal("25000"), LocalDate.now().plusDays(7),
                LocalDate.now(), "Send final order", "Standard packaging",
                List.of(new LeadItemRequest(null, itemA.id(), null, new BigDecimal("10"), new BigDecimal("2500"))),
                null
        ));

        LeadResponse converted = leadService.convertLead(orgA.getId(), userA.getId(), lead.id(),
                new ConvertLeadRequest(
                        ConvertLeadRequest.ConversionMode.CREATE_NEW,
                        null, null, null, null, null, null, null, null,
                        true,
                        warehouseA.id(),
                        LocalDate.now(),
                        LocalDate.now().plusDays(10),
                        null,
                        List.of(new SalesOrderItemRequest(null, itemA.id(), new BigDecimal("10"), new BigDecimal("2500"))),
                        lead.version()
                ));

        Assertions.assertEquals(LeadStage.WON, converted.stage());
        Assertions.assertNotNull(converted.convertedCustomerId());
        Assertions.assertEquals("CUS-001", converted.convertedCustomerCode());
        Assertions.assertNotNull(converted.convertedSalesOrderId());
        Assertions.assertEquals("SO-001", converted.convertedSalesOrderNumber());

        SalesOrderResponse so = salesOrderService.getSalesOrderById(orgA.getId(), converted.convertedSalesOrderId());
        Assertions.assertEquals(SalesOrderStatus.DRAFT, so.status());
        Assertions.assertEquals(0, new BigDecimal("25000.00").compareTo(so.totalAmount()));

        Assertions.assertThrows(IllegalStateException.class, () ->
                leadService.convertLead(orgA.getId(), userA.getId(), lead.id(),
                        new ConvertLeadRequest(
                                ConvertLeadRequest.ConversionMode.LINK_EXISTING,
                                converted.convertedCustomerId(), null, null, null, null, null, null, null,
                                false, null, null, null, null, null, converted.version()
                        )));
    }

    @Test
    void shouldLinkExistingCustomerWithoutCreatingDuplicate() {
        CustomerResponse existing = customerService.createCustomer(orgA.getId(), new CreateCustomerRequest(
                null, "Existing Buyer Co", "Ritu", "+91 94444 44444", "ritu@existing.in",
                "Addr 1", "Addr 1", null, true
        ));
        long countBefore = customerRepository.countByOrganizationId(orgA.getId());
        long soCountBefore = salesOrderRepository.countByOrganizationId(orgA.getId());

        LeadResponse lead = leadService.createLead(orgA.getId(), userA.getId(), new SaveLeadRequest(
                null, "Existing Buyer Co", "Ritu", "+91 94444 44444", null, null,
                null, null, LeadSource.PARTNER, null, null, null, null, null, null, null, null
        ));

        LeadResponse converted = leadService.convertLead(orgA.getId(), userA.getId(), lead.id(),
                new ConvertLeadRequest(
                        ConvertLeadRequest.ConversionMode.LINK_EXISTING,
                        existing.id(), null, null, null, null, null, null, null,
                        false, null, null, null, null, null, lead.version()
                ));

        Assertions.assertEquals(LeadStage.WON, converted.stage());
        Assertions.assertEquals(existing.id(), converted.convertedCustomerId());
        Assertions.assertNull(converted.convertedSalesOrderId());
        Assertions.assertEquals(countBefore, customerRepository.countByOrganizationId(orgA.getId()));
        Assertions.assertEquals(soCountBefore, salesOrderRepository.countByOrganizationId(orgA.getId()));
    }
}
