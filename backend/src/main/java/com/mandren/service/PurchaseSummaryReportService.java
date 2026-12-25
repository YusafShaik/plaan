package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.PurchaseSummaryReportResponse;
import com.mandren.entity.PurchaseOrderStatus;

import java.time.LocalDate;

public interface PurchaseSummaryReportService {

    PurchaseSummaryReportResponse getReport(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            Long supplierId,
            Long warehouseId,
            PurchaseOrderStatus status,
            Pageable pageable);

    byte[] exportCsv(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            Long supplierId,
            Long warehouseId,
            PurchaseOrderStatus status);
}
