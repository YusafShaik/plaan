package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.PurchaseRequisition;
import com.mandren.entity.PurchaseRequisitionStatus;

import java.util.List;
import java.util.Optional;

@Repository
public interface PurchaseRequisitionRepository extends JpaRepository<PurchaseRequisition, Long> {

    Optional<PurchaseRequisition> findByIdAndOrganizationId(Long id, Long organizationId);

    List<PurchaseRequisition> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<PurchaseRequisition> findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(
            Long organizationId, PurchaseRequisitionStatus status);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(pr_number FROM 4) AS INTEGER)), 0) " +
                   "FROM purchase_requisitions " +
                   "WHERE organization_id = :orgId AND pr_number ~ '^PR-[0-9]+$'",
           nativeQuery = true)
    int findMaxPrNumberByOrganizationId(@Param("orgId") Long orgId);
}
