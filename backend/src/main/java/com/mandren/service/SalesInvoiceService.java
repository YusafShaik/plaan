package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateSalesInvoiceRequest;
import com.mandren.dto.request.UpdateSalesInvoiceRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.SalesInvoiceStatus;
import com.mandren.entity.SalesInvoice;
import com.mandren.entity.ProjectBillingMilestone;

import java.util.List;

public interface SalesInvoiceService {

    PageResponse<SalesInvoiceResponse> getSalesInvoices(
            Long orgId,
            String search,
            SalesInvoiceStatus status,
            Pageable pageable
    );

    SalesInvoiceResponse getSalesInvoiceById(Long orgId, Long id);

    String getNextInvoiceNumber(Long orgId);

    List<EligibleDispatchResponse> getEligibleDispatches(Long orgId);

    EligibleDispatchResponse getDispatchDetailsForInvoice(Long orgId, Long dispatchId);

    SalesInvoiceSummaryResponse getSummary(Long orgId);

    SalesInvoiceResponse createSalesInvoice(Long orgId, CreateSalesInvoiceRequest request);

    SalesInvoice createMilestoneInvoice(ProjectBillingMilestone milestone);

    SalesInvoiceResponse updateSalesInvoice(Long orgId, Long id, UpdateSalesInvoiceRequest request);

    SalesInvoiceResponse postSalesInvoice(Long orgId, Long id);

    void deleteSalesInvoice(Long orgId, Long id);

    byte[] generateInvoicePdf(Long orgId, Long id);
}
