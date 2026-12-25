package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.SubcontractReceipt;

import java.util.List;

public interface SubcontractReceiptRepository extends JpaRepository<SubcontractReceipt, Long> {
    List<SubcontractReceipt> findBySubcontractOrderIdOrderByIdAsc(Long subcontractOrderId);
}
