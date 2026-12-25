package com.mandren.service;

import com.mandren.dto.request.CreateSalesInquiryRequest;
import com.mandren.dto.request.UpdateSalesInquiryRequest;
import com.mandren.dto.response.SalesInquiryResponse;

import java.util.List;

public interface PlatformSalesInquiryService {
    SalesInquiryResponse submitInquiry(CreateSalesInquiryRequest request);
    List<SalesInquiryResponse> getAllInquiries();
    SalesInquiryResponse updateInquiry(Long id, UpdateSalesInquiryRequest request);
}
