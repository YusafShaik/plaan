package com.mandren.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.MaintenancePlan;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface MaintenancePlanRepository
        extends JpaRepository<MaintenancePlan, Long>, JpaSpecificationExecutor<MaintenancePlan> {

    Optional<MaintenancePlan> findByIdAndOrganizationId(Long id, Long organizationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from MaintenancePlan p where p.id = :id")
    Optional<MaintenancePlan> findForScheduling(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from MaintenancePlan p where p.id = :id and p.organization.id = :orgId")
    Optional<MaintenancePlan> findForUpdate(@Param("id") Long id, @Param("orgId") Long orgId);

    @Query("""
            select p.id from MaintenancePlan p
            where p.status = 'ACTIVE' and p.organization.active = true
              and p.equipment.recordStatus = 'ACTIVE' and p.nextDueDate <= :cutoff
              and not exists (
                select wo.id from MaintenanceWorkOrder wo where wo.maintenancePlan = p
                  and (wo.scheduledDueDate = p.nextDueDate or wo.status in ('OPEN', 'IN_PROGRESS'))
              )
            order by p.nextDueDate, p.id
            """)
    List<Long> findScheduleCandidates(@Param("cutoff") LocalDate cutoff);

    boolean existsByOrganizationIdAndPlanNumberIgnoreCase(Long organizationId, String planNumber);

    List<MaintenancePlan> findByOrganizationIdAndEquipmentIdOrderByNextDueDateAsc(
            Long organizationId, Long equipmentId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(plan_number FROM 4) AS INTEGER)), 0) "
            + "FROM maintenance_plans "
            + "WHERE organization_id = :orgId AND plan_number ~ '^MP-[0-9]+$'",
            nativeQuery = true)
    int findMaxPlanNumberByOrganizationId(@Param("orgId") Long orgId);
}
