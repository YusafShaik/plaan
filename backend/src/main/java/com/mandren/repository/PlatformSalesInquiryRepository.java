package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.PlatformSalesInquiry;

import java.util.List;

public interface PlatformSalesInquiryRepository extends JpaRepository<PlatformSalesInquiry, Long> {
    List<PlatformSalesInquiry> findAllByOrderByCreatedAtDesc();
}
