package com.mandren.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record OrgSubscriptionResponse(
        String planCode,
        String planName,
        String subscriptionStatus,
        Integer maxUsers,
        long usedUsers,
        Integer maxWarehouses,
        long usedWarehouses,
        LocalDateTime trialEndsAt,
        List<PlanSummary> availablePlans
) {
    public record PlanSummary(
            String code,
            String name,
            Integer maxUsers,
            Integer maxWarehouses,
            BigDecimal monthlyPriceInr,
            String featuresSummary
    ) {}
}
