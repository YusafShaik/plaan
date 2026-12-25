package com.mandren.dto.response;

import lombok.Builder;
import lombok.Data;
import com.mandren.entity.PlatformSalesInquiryStatus;

import java.time.LocalDateTime;

@Data
@Builder
public class SalesInquiryResponse {
    private Long id;
    private String fullName;
    private String workEmail;
    private String company;
    private String phone;
    private String workflow;
    private String teamSize;
    private String notes;
    private PlatformSalesInquiryStatus status;
    private String ownerName;
    private String internalNotes;
    private LocalDateTime contactedAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
