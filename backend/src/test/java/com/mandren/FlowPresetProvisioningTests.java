package com.mandren;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateOrganizationRequest;
import com.mandren.dto.response.OrganizationConfigResponse;
import com.mandren.service.OrganizationConfigService;
import com.mandren.service.PlatformOrganizationService;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@Transactional
class FlowPresetProvisioningTests {

    @Autowired private PlatformOrganizationService organizations;
    @Autowired private OrganizationConfigService configs;

    @Test
    void provisionsDistributorWithDispatchAndCustomizablePolicies() {
        var config = provision("AGRI_DISTRIBUTOR", true);

        assertTrue(config.allowOrgAdminCustomization());
        assertTrue(config.enabledModules().contains("DISPATCH"));
        assertFalse(config.enabledModules().contains("MANUFACTURING"));
        assertTrue(config.flowPolicies().isDispatchRequired());
        assertEquals("BLOCK", config.flowPolicies().getCreditCheckMode());
    }

    @Test
    void provisionsGroceryWithStockAndWithoutManufacturingOrDispatch() {
        var config = provision("RETAIL_GROCERY", false);

        assertFalse(config.allowOrgAdminCustomization());
        assertTrue(config.enabledModules().contains("INVENTORY"));
        assertFalse(config.enabledModules().contains("MANUFACTURING"));
        assertFalse(config.enabledModules().contains("DISPATCH"));
        assertFalse(config.flowPolicies().isDispatchRequired());
        assertEquals("WARN", config.flowPolicies().getCreditCheckMode());
    }

    private OrganizationConfigResponse provision(String preset, boolean allowCustomization) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        var organization = organizations.createOrganization(new CreateOrganizationRequest(
                "Test workspace " + suffix, "India", "INR", "Asia/Kolkata",
                "Test Operator", "operator-" + suffix + "@example.test", preset, allowCustomization));
        return configs.getConfig(organization.id());
    }
}
