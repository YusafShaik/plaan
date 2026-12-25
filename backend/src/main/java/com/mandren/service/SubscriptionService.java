package com.mandren.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.OrgSubscriptionResponse;
import com.mandren.entity.Organization;
import com.mandren.entity.SubscriptionPlan;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.SubscriptionPlanRepository;
import com.mandren.repository.UserRepository;
import com.mandren.repository.WarehouseRepository;

import java.util.List;

@Service
@RequiredArgsConstructor
public class SubscriptionService {

    private final SubscriptionPlanRepository planRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final WarehouseRepository warehouseRepository;

    @Transactional(readOnly = true)
    public OrgSubscriptionResponse getSubscription(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        SubscriptionPlan plan = org.getSubscriptionPlan();
        long usedUsers = userRepository.countByOrganizationIdAndActiveTrue(orgId);
        long usedWarehouses = warehouseRepository.countByOrganizationId(orgId);
        List<OrgSubscriptionResponse.PlanSummary> plans = planRepository.findByActiveTrueOrderByMaxUsersAsc().stream()
                .map(p -> new OrgSubscriptionResponse.PlanSummary(
                        p.getCode(), p.getName(), p.getMaxUsers(), p.getMaxWarehouses(),
                        p.getMonthlyPriceInr(), p.getFeaturesSummary()))
                .toList();

        return new OrgSubscriptionResponse(
                plan != null ? plan.getCode() : "ENTERPRISE",
                plan != null ? plan.getName() : "Enterprise Unlimited",
                org.getSubscriptionStatus(),
                plan != null ? plan.getMaxUsers() : 500,
                usedUsers,
                plan != null ? plan.getMaxWarehouses() : 100,
                usedWarehouses,
                org.getTrialEndsAt(),
                plans
        );
    }

    @Transactional
    public OrgSubscriptionResponse changePlan(Long orgId, String planCode) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        SubscriptionPlan plan = planRepository.findByCodeIgnoreCase(planCode.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Subscription plan not found: " + planCode));
        long activeUsers = userRepository.countByOrganizationIdAndActiveTrue(orgId);
        if (activeUsers > plan.getMaxUsers()) {
            throw new IllegalStateException(
                    "Cannot downgrade to " + plan.getName() + " (" + plan.getMaxUsers()
                            + " seats) while " + activeUsers + " active users exist.");
        }
        org.setSubscriptionPlan(plan);
        org.setSubscriptionStatus("TRIAL".equalsIgnoreCase(plan.getCode()) ? "TRIAL" : "ACTIVE");
        organizationRepository.save(org);
        return getSubscription(orgId);
    }

    @Transactional(readOnly = true)
    public void assertUserSeatAvailable(Long orgId) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        SubscriptionPlan plan = org.getSubscriptionPlan();
        if (plan == null) return;
        long used = userRepository.countByOrganizationIdAndActiveTrue(orgId);
        if (used >= plan.getMaxUsers()) {
            throw new IllegalStateException(
                    "Seat limit reached (" + used + "/" + plan.getMaxUsers() + " users on " + plan.getName()
                            + " plan). Upgrade your subscription plan to invite more team members.");
        }
    }

    @Transactional(readOnly = true)
    public void assertWarehouseQuotaAvailable(Long orgId) {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        SubscriptionPlan plan = org.getSubscriptionPlan();
        if (plan == null) return;
        long used = warehouseRepository.countByOrganizationId(orgId);
        if (used >= plan.getMaxWarehouses()) {
            throw new IllegalStateException(
                    "Warehouse quota reached (" + used + "/" + plan.getMaxWarehouses() + " on " + plan.getName()
                            + " plan). Upgrade your subscription plan to add more warehouses.");
        }
    }
}
