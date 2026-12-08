package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.ConvertLeadRequest;
import si.plaan.dto.request.CreateLeadActivityRequest;
import si.plaan.dto.request.SaveLeadRequest;
import si.plaan.dto.request.UpdateLeadStageRequest;
import si.plaan.dto.response.LeadResponse;
import si.plaan.dto.response.LeadSummaryResponse;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.UserSummaryResponse;
import si.plaan.entity.LeadStage;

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
