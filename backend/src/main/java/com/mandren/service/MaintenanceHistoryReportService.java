package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.MaintenanceHistoryReportResponse;
import com.mandren.entity.MaintenanceWorkOrderType;

import java.time.LocalDate;

public interface MaintenanceHistoryReportService {

    MaintenanceHistoryReportResponse getReport(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            Long equipmentId,
            MaintenanceWorkOrderType maintenanceType,
            String technician,
            Boolean machineOperational,
            Pageable pageable);

    byte[] exportCsv(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            Long equipmentId,
            MaintenanceWorkOrderType maintenanceType,
            String technician,
            Boolean machineOperational);
}
