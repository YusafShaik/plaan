package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.MrpRun;

import java.util.List;
import java.util.Optional;

@Repository
public interface MrpRunRepository extends JpaRepository<MrpRun, Long> {

    List<MrpRun> findByOrganizationIdOrderByIdDesc(Long organizationId);

    Optional<MrpRun> findByIdAndOrganizationId(Long id, Long organizationId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(run_number FROM 5) AS INTEGER)), 0) FROM mrp_runs WHERE organization_id = :orgId AND run_number ~ '^MRP-[0-9]+$'", nativeQuery = true)
    int findMaxRunNumberByOrganizationId(@Param("orgId") Long orgId);
}
