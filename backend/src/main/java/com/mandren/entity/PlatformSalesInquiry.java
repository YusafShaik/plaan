package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "platform_sales_inquiries")
public class PlatformSalesInquiry extends BaseEntity {

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(name = "work_email", nullable = false, length = 160)
    private String workEmail;

    @Column(nullable = false, length = 160)
    private String company;

    @Column(length = 40)
    private String phone;

    @Column(length = 120)
    private String workflow;

    @Column(name = "team_size", length = 40)
    private String teamSize;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private PlatformSalesInquiryStatus status = PlatformSalesInquiryStatus.NEW;

    @Column(name = "owner_name", length = 120)
    private String ownerName;

    @Column(name = "internal_notes", columnDefinition = "TEXT")
    private String internalNotes;

    @Column(name = "contacted_at")
    private LocalDateTime contactedAt;
}
