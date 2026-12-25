package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateSupplierPaymentRequest;
import com.mandren.dto.request.UpdateSupplierPaymentRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.SupplierPaymentStatus;

import java.util.List;

public interface SupplierPaymentService {

    PageResponse<SupplierPaymentResponse> getPayments(
            Long orgId,
            String search,
            SupplierPaymentStatus status,
            Pageable pageable
    );

    SupplierPaymentResponse getPaymentById(Long orgId, Long id);

    String getNextPaymentNumber(Long orgId);

    List<EligiblePurchaseInvoiceResponse> getEligibleInvoices(Long orgId);

    EligiblePurchaseInvoiceResponse getInvoiceDetailsForPayment(Long orgId, Long invoiceId);

    SupplierPaymentResponse createPayment(Long orgId, CreateSupplierPaymentRequest request);

    SupplierPaymentResponse updatePayment(Long orgId, Long id, UpdateSupplierPaymentRequest request);

    SupplierPaymentResponse postPayment(Long orgId, Long id);

    void deletePayment(Long orgId, Long id);

    byte[] generatePaymentPdf(Long orgId, Long id);
}
