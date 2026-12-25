package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateQuotationRequest;
import com.mandren.dto.request.UpdateQuotationRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.QuotationResponse;
import com.mandren.dto.response.QuotationSummaryResponse;
import com.mandren.dto.response.SalesOrderResponse;
import com.mandren.entity.QuotationStatus;

public interface QuotationService {

    PageResponse<QuotationResponse> getQuotations(
            Long orgId, String search, QuotationStatus status, Long customerId, Pageable pageable);

    QuotationSummaryResponse getSummary(Long orgId);

    String getNextQuoteNumber(Long orgId);

    QuotationResponse getQuotationById(Long orgId, Long id);

    QuotationResponse createQuotation(Long orgId, CreateQuotationRequest request);

    QuotationResponse updateQuotation(Long orgId, Long id, UpdateQuotationRequest request);

    QuotationResponse updateStatus(Long orgId, Long id, QuotationStatus status);

    QuotationResponse createRevision(Long orgId, Long id);

    SalesOrderResponse convertToSalesOrder(Long orgId, Long id, Long dispatchWarehouseId);

    void deleteDraftQuotation(Long orgId, Long id);

    byte[] generateQuotationPdf(Long orgId, Long id);
}
