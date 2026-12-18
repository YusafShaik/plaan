package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CreateWorkCenterRequest;
import si.plaan.dto.request.UpdateWorkCenterRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.WorkCenterLoadRowResponse;
import si.plaan.dto.response.WorkCenterResponse;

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
