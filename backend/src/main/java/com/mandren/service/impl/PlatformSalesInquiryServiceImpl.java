package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.CreateSalesInquiryRequest;
import com.mandren.dto.request.UpdateSalesInquiryRequest;
import com.mandren.dto.response.SalesInquiryResponse;
import com.mandren.entity.PlatformSalesInquiry;
import com.mandren.entity.PlatformSalesInquiryStatus;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.PlatformSalesInquiryRepository;
import com.mandren.service.PlatformSalesInquiryService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class PlatformSalesInquiryServiceImpl implements PlatformSalesInquiryService {

    private final PlatformSalesInquiryRepository inquiryRepository;

    @Override
    @Transactional
    public SalesInquiryResponse submitInquiry(CreateSalesInquiryRequest request) {
        PlatformSalesInquiry inquiry = PlatformSalesInquiry.builder()
                .fullName(request.getFullName().trim())
                .workEmail(request.getWorkEmail().trim().toLowerCase(Locale.ROOT))
                .company(request.getCompany().trim())
                .phone(trimToNull(request.getPhone()))
                .workflow(trimToNull(request.getWorkflow()))
                .teamSize(trimToNull(request.getTeamSize()))
                .notes(trimToNull(request.getNotes()))
                .status(PlatformSalesInquiryStatus.NEW)
                .build();

        return toResponse(inquiryRepository.save(inquiry));
    }

    @Override
    @Transactional(readOnly = true)
    public List<SalesInquiryResponse> getAllInquiries() {
        return inquiryRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public SalesInquiryResponse updateInquiry(Long id, UpdateSalesInquiryRequest request) {
        PlatformSalesInquiry inquiry = inquiryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Sales inquiry not found"));

        if (request.getStatus() != null) {
            if (inquiry.getContactedAt() == null && request.getStatus() != PlatformSalesInquiryStatus.NEW) {
                inquiry.setContactedAt(LocalDateTime.now());
            }
            inquiry.setStatus(request.getStatus());
        }
        if (request.getOwnerName() != null) {
            inquiry.setOwnerName(trimToNull(request.getOwnerName()));
        }
        if (request.getInternalNotes() != null) {
            inquiry.setInternalNotes(trimToNull(request.getInternalNotes()));
        }

        return toResponse(inquiryRepository.save(inquiry));
    }

    private SalesInquiryResponse toResponse(PlatformSalesInquiry inquiry) {
        return SalesInquiryResponse.builder()
                .id(inquiry.getId())
                .fullName(inquiry.getFullName())
                .workEmail(inquiry.getWorkEmail())
                .company(inquiry.getCompany())
                .phone(inquiry.getPhone())
                .workflow(inquiry.getWorkflow())
                .teamSize(inquiry.getTeamSize())
                .notes(inquiry.getNotes())
                .status(inquiry.getStatus())
                .ownerName(inquiry.getOwnerName())
                .internalNotes(inquiry.getInternalNotes())
                .contactedAt(inquiry.getContactedAt())
                .createdAt(inquiry.getCreatedAt())
                .updatedAt(inquiry.getUpdatedAt())
                .build();
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
