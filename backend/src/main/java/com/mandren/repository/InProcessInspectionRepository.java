package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.InProcessInspection;

import java.util.List;
import java.util.Optional;

public interface InProcessInspectionRepository extends JpaRepository<InProcessInspection, Long> {

    Optional<InProcessInspection> findByIdAndOrganizationId(Long id, Long organizationId);

    List<InProcessInspection> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<InProcessInspection> findByProductionOrderIdOrderByIdAsc(Long productionOrderId);

    List<InProcessInspection> findByOperationIdOrderByIdDesc(Long operationId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(inspection_number FROM 6) AS INTEGER)), 0) " +
                   "FROM in_process_inspections " +
                   "WHERE organization_id = :orgId AND inspection_number ~ '^IPQC-[0-9]+$'",
           nativeQuery = true)
    int findMaxInspectionNumberByOrganizationId(@Param("orgId") Long orgId);
}
