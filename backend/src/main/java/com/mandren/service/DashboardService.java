package com.mandren.service;

import com.mandren.dto.response.DashboardOverviewResponse;

public interface DashboardService {

    DashboardOverviewResponse getOverview(Long orgId);
}
