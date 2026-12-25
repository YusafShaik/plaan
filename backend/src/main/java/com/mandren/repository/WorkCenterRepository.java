package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.WorkCenter;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkCenterRepository extends JpaRepository<WorkCenter, Long>, JpaSpecificationExecutor<WorkCenter> {

    Optional<WorkCenter> findByIdAndOrganizationId(Long id, Long organizationId);

    Optional<WorkCenter> findByOrganizationIdAndCodeIgnoreCase(Long organizationId, String code);

    boolean existsByOrganizationIdAndCodeIgnoreCase(Long organizationId, String code);

    List<WorkCenter> findByOrganizationIdAndActiveTrueOrderByCodeAsc(Long organizationId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(code FROM 4) AS INTEGER)), 0) " +
                   "FROM work_centers " +
                   "WHERE organization_id = :orgId AND code ~ '^WC-[0-9]+$'",
           nativeQuery = true)
    int findMaxWorkCenterNumberByOrganizationId(@Param("orgId") Long orgId);
}
