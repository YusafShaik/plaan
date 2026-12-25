package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.SupplierRfq;

import java.util.List;
import java.util.Optional;

@Repository
public interface SupplierRfqRepository extends JpaRepository<SupplierRfq, Long> {

    Optional<SupplierRfq> findByIdAndOrganizationId(Long id, Long organizationId);

    List<SupplierRfq> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<SupplierRfq> findByOrganizationIdAndRequisitionId(Long organizationId, Long requisitionId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(rfq_number FROM 5) AS INTEGER)), 0) " +
                   "FROM supplier_rfqs " +
                   "WHERE organization_id = :orgId AND rfq_number ~ '^RFQ-[0-9]+$'",
           nativeQuery = true)
    int findMaxRfqNumberByOrganizationId(@Param("orgId") Long orgId);
}
