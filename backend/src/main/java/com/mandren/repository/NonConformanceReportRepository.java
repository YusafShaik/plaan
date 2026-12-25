package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.NcrSourceType;
import com.mandren.entity.NcrStatus;
import com.mandren.entity.NonConformanceReport;

import java.util.List;
import java.util.Optional;

public interface NonConformanceReportRepository extends JpaRepository<NonConformanceReport, Long> {

    Optional<NonConformanceReport> findByIdAndOrganizationId(Long id, Long organizationId);

    List<NonConformanceReport> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<NonConformanceReport> findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(Long organizationId, NcrStatus status);

    List<NonConformanceReport> findByOrganizationIdAndSourceTypeOrderByCreatedAtDescIdDesc(Long organizationId, NcrSourceType sourceType);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(ncr_number FROM 5) AS INTEGER)), 0) " +
                   "FROM non_conformance_reports " +
                   "WHERE organization_id = :orgId AND ncr_number ~ '^NCR-[0-9]+$'",
           nativeQuery = true)
    int findMaxNcrNumberByOrganizationId(@Param("orgId") Long orgId);
}
