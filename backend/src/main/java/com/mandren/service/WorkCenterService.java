package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateWorkCenterRequest;
import com.mandren.dto.request.UpdateWorkCenterRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.WorkCenterLoadRowResponse;
import com.mandren.dto.response.WorkCenterResponse;

import java.util.List;

public interface WorkCenterService {
    PageResponse<WorkCenterResponse> getWorkCenters(Long orgId, String search, Boolean active, Pageable pageable);
    List<WorkCenterResponse> listActive(Long orgId);
    WorkCenterResponse getById(Long orgId, Long id);
    String getNextCode(Long orgId);
    WorkCenterResponse create(Long orgId, CreateWorkCenterRequest request);
    WorkCenterResponse update(Long orgId, Long id, UpdateWorkCenterRequest request);
    WorkCenterResponse toggleStatus(Long orgId, Long id);
    List<WorkCenterLoadRowResponse> getLoadReport(Long orgId, int days);
}
