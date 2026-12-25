package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateSalesCreditNoteRequest;
import com.mandren.dto.request.UpdateSalesCreditNoteRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.SalesCreditNoteStatus;

import java.util.List;

public interface SalesCreditNoteService {

    PageResponse<SalesCreditNoteResponse> getCreditNotes(
            Long orgId, String search, SalesCreditNoteStatus status, Pageable pageable);

    SalesCreditNoteResponse getCreditNoteById(Long orgId, Long id);

    String getNextCreditNoteNumber(Long orgId);

    List<EligibleCreditInvoiceResponse> getEligibleInvoices(Long orgId);

    EligibleCreditInvoiceResponse getInvoiceDetailsForCredit(Long orgId, Long invoiceId);

    SalesCreditNoteResponse createCreditNote(Long orgId, CreateSalesCreditNoteRequest request);

    SalesCreditNoteResponse updateCreditNote(Long orgId, Long id, UpdateSalesCreditNoteRequest request);

    SalesCreditNoteResponse postCreditNote(Long orgId, Long id);

    void deleteCreditNote(Long orgId, Long id);
}
