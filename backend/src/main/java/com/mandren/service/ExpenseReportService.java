package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.response.ExpenseReportResponse;
import com.mandren.entity.PaymentMethod;

import java.time.LocalDate;

public interface ExpenseReportService {

    ExpenseReportResponse getReport(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            Long categoryId,
            PaymentMethod paymentMethod,
            String search,
            Pageable pageable);

    byte[] exportCsv(
            Long orgId,
            LocalDate fromDate,
            LocalDate toDate,
            Long categoryId,
            PaymentMethod paymentMethod,
            String search);
}
