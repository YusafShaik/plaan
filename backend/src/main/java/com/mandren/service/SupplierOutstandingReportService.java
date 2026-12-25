package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.SupplierOutstandingReportResponse;
import com.mandren.entity.DeliveryScheduleStatus;
import com.mandren.entity.InvoicePaymentStatus;

import java.time.LocalDate;

public interface SupplierOutstandingReportService {

    SupplierOutstandingReportResponse getReport(
            Long orgId,
            Long supplierId,
            LocalDate invoiceFrom,
            LocalDate invoiceTo,
            LocalDate dueFrom,
            LocalDate dueTo,
            InvoicePaymentStatus paymentStatus,
            DeliveryScheduleStatus dueStatus,
            Pageable pageable);

    byte[] exportCsv(
            Long orgId,
            Long supplierId,
            LocalDate invoiceFrom,
            LocalDate invoiceTo,
            LocalDate dueFrom,
            LocalDate dueTo,
            InvoicePaymentStatus paymentStatus,
            DeliveryScheduleStatus dueStatus);
}
