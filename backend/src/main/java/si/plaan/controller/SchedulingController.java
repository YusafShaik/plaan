package si.plaan.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import si.plaan.dto.request.CalendarEntryRequest;
import si.plaan.dto.request.RescheduleOperationRequest;
import si.plaan.dto.response.ApiResponse;
import si.plaan.dto.response.AtpCtpResponse;
import si.plaan.dto.response.SchedulingBoardResponse;
import si.plaan.security.CustomUserDetails;
import si.plaan.service.FiniteSchedulingService;

import java.math.BigDecimal;
import java.time.LocalDate;

@RestController
@RequestMapping({"/api/v1/scheduling", "/api/scheduling"})
@RequiredArgsConstructor
public class SchedulingController {

    private final FiniteSchedulingService schedulingService;

    @GetMapping("/board")
    public ResponseEntity<ApiResponse<SchedulingBoardResponse>> getBoard(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                schedulingService.getBoard(userDetails.getOrganizationId(), fromDate, toDate)));
    }

    @PostMapping("/auto-schedule")
    public ResponseEntity<ApiResponse<SchedulingBoardResponse>> autoSchedule(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Operations packed onto finite work center capacity",
                schedulingService.autoSchedule(userDetails.getOrganizationId(), fromDate)));
    }

    @PatchMapping("/operations/{id}")
    public ResponseEntity<ApiResponse<SchedulingBoardResponse.ScheduledOperationBar>> rescheduleOperation(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody RescheduleOperationRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Operation rescheduled",
                schedulingService.rescheduleOperation(userDetails.getOrganizationId(), id, request)));
    }

    @GetMapping("/atp-ctp")
    public ResponseEntity<ApiResponse<AtpCtpResponse>> calculateAtpCtp(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam Long itemId,
            @RequestParam(defaultValue = "1") BigDecimal quantity,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate requestedDate
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                schedulingService.calculateAtpCtp(userDetails.getOrganizationId(), itemId, quantity, requestedDate)));
    }

    @PostMapping("/calendars")
    public ResponseEntity<ApiResponse<SchedulingBoardResponse.BlackoutBlock>> createCalendarEntry(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CalendarEntryRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Work center calendar entry added",
                schedulingService.createCalendarEntry(userDetails.getOrganizationId(), request)));
    }

    @DeleteMapping("/calendars/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteCalendarEntry(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        schedulingService.deleteCalendarEntry(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Calendar entry removed", null));
    }
}
