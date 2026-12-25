package com.mandren.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.SubcontractOrder;
import com.mandren.entity.SubcontractOrderStatus;

import java.util.List;
import java.util.Optional;

public interface SubcontractOrderRepository extends JpaRepository<SubcontractOrder, Long> {

    boolean existsByOrganizationIdAndJobNumber(Long organizationId, String jobNumber);

    Optional<SubcontractOrder> findByIdAndOrganizationId(Long id, Long organizationId);

    List<SubcontractOrder> findByOrganizationIdAndStatusInOrderByJobDateAscIdAsc(
            Long organizationId, List<SubcontractOrderStatus> statuses);

    @Query("""
        SELECT o FROM SubcontractOrder o
        WHERE o.organization.id = :orgId
          AND (:status IS NULL OR o.status = :status)
          AND (
            :search IS NULL OR :search = '' OR
            LOWER(o.jobNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR
            LOWER(o.supplier.name) LIKE LOWER(CONCAT('%', :search, '%')) OR
            LOWER(o.supplier.supplierCode) LIKE LOWER(CONCAT('%', :search, '%'))
          )
        """)
    Page<SubcontractOrder> search(
            @Param("orgId") Long orgId,
            @Param("search") String search,
            @Param("status") SubcontractOrderStatus status,
            Pageable pageable);

    @Query("""
        SELECT COALESCE(MAX(CAST(SUBSTRING(o.jobNumber, LENGTH(:prefix) + 1) AS int)), 0)
        FROM SubcontractOrder o
        WHERE o.organization.id = :orgId AND o.jobNumber LIKE CONCAT(:prefix, '%')
        """)
    int findMaxJobNumber(@Param("orgId") Long orgId, @Param("prefix") String prefix);
}