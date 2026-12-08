package si.plaan.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import si.plaan.dto.request.ConvertLeadRequest;
import si.plaan.dto.request.CreateLeadActivityRequest;
import si.plaan.dto.request.SaveLeadRequest;
import si.plaan.dto.request.UpdateLeadStageRequest;
import si.plaan.dto.response.ApiResponse;
import si.plaan.dto.response.LeadResponse;
import si.plaan.dto.response.LeadSummaryResponse;
import si.plaan.dto.response.NextCodeResponse;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.UserSummaryResponse;
import si.plaan.entity.LeadStage;
import si.plaan.security.CustomUserDetails;
import si.plaan.service.LeadService;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/crm/leads")
@RequiredArgsConstructor
public class LeadController {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "nextFollowUpDate", "createdAt", "updatedAt", "estimatedValue", "companyName", "leadCode", "stage"
    );

    private final LeadService leadService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<LeadResponse>>> getLeads(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) LeadStage stage,
            @RequestParam(required = false) Long ownerId,
            @RequestParam(required = false) String followUpScope,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "nextFollowUpDate") String sortBy,
            @RequestParam(defaultValue = "asc") String direction) {

        String safeSort = ALLOWED_SORT_FIELDS.contains(sortBy) ? sortBy : "nextFollowUpDate";
        Sort sort = "desc".equalsIgnoreCase(direction) ? Sort.by(safeSort).descending() : Sort.by(safeSort).ascending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        return ResponseEntity.ok(ApiResponse.success(
                leadService.getLeads(userDetails.getOrganizationId(), search, stage, ownerId, followUpScope, pageable)
        ));
    }

    @GetMapping("/next-code")
    public ResponseEntity<ApiResponse<NextCodeResponse>> getNextCode(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(leadService.getNextLeadCode(userDetails.getOrganizationId()))
        ));
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<LeadSummaryResponse>> getSummary(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long ownerId) {
        return ResponseEntity.ok(ApiResponse.success(
                leadService.getSummary(userDetails.getOrganizationId(), ownerId)
        ));
    }

    @GetMapping("/owners")
    public ResponseEntity<ApiResponse<List<UserSummaryResponse>>> getOwners(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                leadService.getOwners(userDetails.getOrganizationId())
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<LeadResponse>> getLeadById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                leadService.getLeadById(userDetails.getOrganizationId(), id)
        ));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<LeadResponse>> createLead(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody SaveLeadRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Lead created successfully",
                leadService.createLead(userDetails.getOrganizationId(), userDetails.getId(), request)
        ));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<LeadResponse>> updateLead(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody SaveLeadRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Lead updated successfully",
                leadService.updateLead(userDetails.getOrganizationId(), id, request)
        ));
    }

    @PatchMapping("/{id}/stage")
    public ResponseEntity<ApiResponse<LeadResponse>> updateStage(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateLeadStageRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Lead stage updated",
                leadService.updateStage(userDetails.getOrganizationId(), userDetails.getId(), id, request)
        ));
    }

    @PostMapping("/{id}/reopen")
    public ResponseEntity<ApiResponse<LeadResponse>> reopenLead(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Lead reopened",
                leadService.reopenLead(userDetails.getOrganizationId(), userDetails.getId(), id)
        ));
    }

    @PostMapping("/{id}/activities")
    public ResponseEntity<ApiResponse<LeadResponse>> addActivity(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody CreateLeadActivityRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Activity logged",
                leadService.addActivity(userDetails.getOrganizationId(), userDetails.getId(), id, request)
        ));
    }

    @PostMapping("/{id}/convert")
    public ResponseEntity<ApiResponse<LeadResponse>> convertLead(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody ConvertLeadRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Lead converted successfully",
                leadService.convertLead(userDetails.getOrganizationId(), userDetails.getId(), id, request)
        ));
    }
}
