package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.ConvertLeadRequest;
import com.mandren.dto.request.CreateLeadActivityRequest;
import com.mandren.dto.request.SaveLeadRequest;
import com.mandren.dto.request.UpdateLeadStageRequest;
import com.mandren.dto.response.LeadResponse;
import com.mandren.dto.response.LeadSummaryResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.UserSummaryResponse;
import com.mandren.entity.LeadStage;

import java.util.List;

public interface LeadService {

    PageResponse<LeadResponse> getLeads(
            Long orgId,
            String search,
            LeadStage stage,
            Long ownerId,
            String followUpScope,
            Pageable pageable);

    LeadResponse getLeadById(Long orgId, Long id);

    LeadSummaryResponse getSummary(Long orgId, Long ownerId);

    String getNextLeadCode(Long orgId);

    List<UserSummaryResponse> getOwners(Long orgId);

    LeadResponse createLead(Long orgId, Long userId, SaveLeadRequest request);

    LeadResponse updateLead(Long orgId, Long id, SaveLeadRequest request);

    LeadResponse updateStage(Long orgId, Long userId, Long id, UpdateLeadStageRequest request);

    LeadResponse reopenLead(Long orgId, Long userId, Long id);

    LeadResponse addActivity(Long orgId, Long userId, Long id, CreateLeadActivityRequest request);

    LeadResponse convertLead(Long orgId, Long userId, Long id, ConvertLeadRequest request);
}
