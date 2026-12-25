package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.RejectionReportResponse;
import com.mandren.entity.InspectionType;

import java.time.LocalDate;

public interface RejectionReportService {

    RejectionReportResponse getReport(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            InspectionType inspectionType,
            Long itemId,
            Long warehouseId,
            Long supplierId,
            Long productionOrderId,
            Pageable pageable);

    byte[] exportCsv(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            InspectionType inspectionType,
            Long itemId,
            Long warehouseId,
            Long supplierId,
            Long productionOrderId);
}
