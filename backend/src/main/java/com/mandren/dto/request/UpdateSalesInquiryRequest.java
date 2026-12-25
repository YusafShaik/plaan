package com.mandren.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Data;
import com.mandren.entity.PlatformSalesInquiryStatus;

@Data
public class UpdateSalesInquiryRequest {

    private PlatformSalesInquiryStatus status;

    @Size(max = 120)
    private String ownerName;

    @Size(max = 4000)
    private String internalNotes;
}
