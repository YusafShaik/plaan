package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.DueOverdueMaintenanceReportResponse;
import com.mandren.entity.MaintenanceScheduleStatus;

import java.time.LocalDate;

public interface DueOverdueMaintenanceReportService {

    DueOverdueMaintenanceReportResponse getReport(
            Long orgId,
            Long equipmentId,
            MaintenanceScheduleStatus dueStatus,
            LocalDate nextDueFrom,
            LocalDate nextDueTo,
            String workOrderStatus,
            Pageable pageable);

    byte[] exportCsv(
            Long orgId,
            Long equipmentId,
            MaintenanceScheduleStatus dueStatus,
            LocalDate nextDueFrom,
            LocalDate nextDueTo,
            String workOrderStatus);
}
