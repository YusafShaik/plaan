package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import com.mandren.repository.MaintenancePlanRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

@Component
@RequiredArgsConstructor
@Slf4j
public class MaintenanceScheduleRunner {
    private final MaintenancePlanRepository plans;
    private final MaintenanceWorkOrderService workOrders;

    @Value("${app.maintenance.lead-days:7}")
    private int leadDays;

    @Scheduled(cron = "${app.maintenance.cron:0 0 2 * * *}", zone = "UTC")
    public void generateUpcomingWorkOrders() {
        Instant now = Instant.now();
        int days = Math.max(0, leadDays);
        // Local dates can already be tomorrow for tenants east of UTC.
        LocalDate cutoff = LocalDate.ofInstant(now, ZoneOffset.UTC).plusDays(days + 1L);
        for (Long planId : plans.findScheduleCandidates(cutoff)) {
            try {
                workOrders.schedulePreventiveWorkOrder(planId, now, days);
            } catch (RuntimeException ex) {
                log.error("Could not schedule maintenance plan {}", planId, ex);
            }
        }
    }
}
