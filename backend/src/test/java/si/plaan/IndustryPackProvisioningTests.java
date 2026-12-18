package si.plaan;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.CreateOrganizationRequest;
import si.plaan.dto.response.*;
import si.plaan.entity.ApprovalRule;
import si.plaan.repository.ApprovalRuleRepository;
import si.plaan.service.*;

import java.util.List;
import java.util.UUID;

@SpringBootTest
@Transactional
public class IndustryPackProvisioningTests {

    @Autowired private PlatformOrganizationService platformOrganizationService;
    @Autowired private OrganizationConfigService organizationConfigService;
    @Autowired private CustomFieldService customFieldService;
    @Autowired private CustomMetricService customMetricService;
    @Autowired private ApprovalRuleRepository approvalRuleRepository;

    @Test
    public void testProvisionEngineeringEtoPackSeedsAllConfigFieldsMetricsAndApprovals() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        OrganizationResponse org = platformOrganizationService.createOrganization(new CreateOrganizationRequest(
                "ETO Heavy Works " + uid, "India", "INR", "Asia/Kolkata",
                "Chief Engineer", "eto-" + uid + "@plaan.local",
                "FULL_MANUFACTURING", true, "ENGINEERING_ETO"));

        OrganizationConfigResponse cfg = organizationConfigService.getConfig(org.id());
        Assertions.assertTrue(cfg.flowPolicies().isIncomingQcRequired());
        Assertions.assertTrue(cfg.flowPolicies().isFinishedGoodsQcRequired());
        Assertions.assertEquals("REQUIRED", cfg.flowPolicies().getLotTracking());
        Assertions.assertEquals("BLOCK", cfg.flowPolicies().getCreditCheckMode());

        List<CustomFieldDefinitionResponse> itemFields = customFieldService.getDefinitions(org.id(), "ITEM");
        Assertions.assertEquals(5, itemFields.size());
        Assertions.assertTrue(itemFields.stream().anyMatch(f -> "drawing_no".equals(f.fieldKey())));
        Assertions.assertTrue(itemFields.stream().anyMatch(f -> "heat_batch_no".equals(f.fieldKey())));

        List<CustomMetricValueResponse> evaluated = customMetricService.evaluateMetrics(org.id());
        Assertions.assertEquals(5, evaluated.size());

        List<ApprovalRule> rules = approvalRuleRepository
                .findByOrganizationIdOrderByEntityTypeAscPriorityAscIdAsc(org.id());
        Assertions.assertEquals(2, rules.size());
    }

    @Test
    public void testProvisionPrecisionJobShopPackSeedsAllConfigFieldsMetricsAndApprovals() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        OrganizationResponse org = platformOrganizationService.createOrganization(new CreateOrganizationRequest(
                "CNC Precision " + uid, "India", "INR", "Asia/Kolkata",
                "Plant Head", "cnc-" + uid + "@plaan.local",
                "FULL_MANUFACTURING", false, "PRECISION_JOB_SHOP"));

        OrganizationConfigResponse cfg = organizationConfigService.getConfig(org.id());
        Assertions.assertFalse(cfg.allowOrgAdminCustomization());
        Assertions.assertTrue(cfg.flowPolicies().isIncomingQcRequired());
        Assertions.assertTrue(cfg.flowPolicies().isFinishedGoodsQcRequired());
        Assertions.assertFalse(cfg.enabledModules().contains("CRM"));
        Assertions.assertTrue(cfg.enabledModules().contains("MANUFACTURING"));

        List<CustomFieldDefinitionResponse> itemFields = customFieldService.getDefinitions(org.id(), "ITEM");
        Assertions.assertEquals(6, itemFields.size());

        List<CustomMetricValueResponse> evaluated = customMetricService.evaluateMetrics(org.id());
        Assertions.assertEquals(5, evaluated.size());

        List<ApprovalRule> rules = approvalRuleRepository
                .findByOrganizationIdOrderByEntityTypeAscPriorityAscIdAsc(org.id());
        Assertions.assertEquals(2, rules.size());
    }
}
