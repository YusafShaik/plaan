package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.InspectionSummaryReportResponse;
import com.mandren.entity.InspectionType;

import java.time.LocalDate;

public interface InspectionSummaryReportService {

    InspectionSummaryReportResponse getReport(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            InspectionType inspectionType,
            Long itemId,
            Long warehouseId,
            String status,
            boolean rejectedOnly,
            Pageable pageable);

    default InspectionSummaryReportResponse getReport(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            InspectionType inspectionType,
            Long itemId,
            Long warehouseId,
            String status,
            Pageable pageable) {
        return getReport(orgId, fromDate, toDate, inspectionType, itemId, warehouseId, status, false, pageable);
    }

    byte[] exportCsv(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            InspectionType inspectionType,
            Long itemId,
            Long warehouseId,
            String status,
            boolean rejectedOnly);

    default byte[] exportCsv(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            InspectionType inspectionType,
            Long itemId,
            Long warehouseId,
            String status) {
        return exportCsv(orgId, fromDate, toDate, inspectionType, itemId, warehouseId, status, false);
    }
}
