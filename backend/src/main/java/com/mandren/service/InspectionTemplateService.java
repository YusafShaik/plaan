package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateInspectionTemplateRequest;
import com.mandren.dto.request.UpdateInspectionTemplateRequest;
import com.mandren.dto.response.InspectionTemplateResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.InspectionTemplateStatus;
import com.mandren.entity.InspectionType;

public interface InspectionTemplateService {

    PageResponse<InspectionTemplateResponse> getTemplates(
            Long orgId,
            String search,
            InspectionTemplateStatus status,
            InspectionType inspectionType,
            Pageable pageable
    );

    InspectionTemplateResponse getById(Long orgId, Long id);

    String getNextTemplateCode(Long orgId);

    InspectionTemplateResponse create(Long orgId, CreateInspectionTemplateRequest request);

    InspectionTemplateResponse update(Long orgId, Long id, UpdateInspectionTemplateRequest request);

    InspectionTemplateResponse activate(Long orgId, Long id);

    InspectionTemplateResponse deactivate(Long orgId, Long id);

    void deleteDraft(Long orgId, Long id);

    InspectionTemplateResponse getActiveForItemAndType(Long orgId, Long itemId, InspectionType inspectionType);
}
