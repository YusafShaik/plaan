package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateMaintenancePlanRequest;
import com.mandren.dto.request.UpdateMaintenancePlanRequest;
import com.mandren.dto.response.MaintenancePlanResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.MaintenancePlanStatus;
import com.mandren.entity.MaintenanceScheduleStatus;

import java.util.List;

public interface MaintenancePlanService {

    PageResponse<MaintenancePlanResponse> getPlans(
            Long orgId,
            String search,
            MaintenancePlanStatus status,
            MaintenanceScheduleStatus scheduleStatus,
            Long equipmentId,
            Pageable pageable
    );

    List<MaintenancePlanResponse> getPlansByEquipment(Long orgId, Long equipmentId);

    MaintenancePlanResponse getById(Long orgId, Long id);

    String getNextPlanNumber(Long orgId);

    MaintenancePlanResponse create(Long orgId, CreateMaintenancePlanRequest request);

    MaintenancePlanResponse update(Long orgId, Long id, UpdateMaintenancePlanRequest request);

    MaintenancePlanResponse activate(Long orgId, Long id);

    MaintenancePlanResponse deactivate(Long orgId, Long id);
}
