package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.response.ApiResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.AiCopilotService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/dashboard/copilot")
@RequiredArgsConstructor
public class AiCopilotController {

    public record CopilotQueryRequest(String question) {}

    private final AiCopilotService aiCopilotService;

    @PostMapping("/query")
    public ResponseEntity<ApiResponse<AiCopilotService.CopilotAnswer>> query(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody CopilotQueryRequest request) {
        String question = request != null ? request.question() : "";
        return ResponseEntity.ok(ApiResponse.success(
                aiCopilotService.query(userDetails.getOrganizationId(), question)));
    }

    @GetMapping("/anomalies")
    public ResponseEntity<ApiResponse<List<AiCopilotService.AnomalyAlert>>> anomalies(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                aiCopilotService.detectAnomalies(userDetails.getOrganizationId())));
    }
}
