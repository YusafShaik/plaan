package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CreateQuotationRequest;
import si.plaan.dto.request.UpdateQuotationRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.QuotationResponse;
import si.plaan.dto.response.QuotationSummaryResponse;
import si.plaan.dto.response.SalesOrderResponse;
import si.plaan.entity.QuotationStatus;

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
