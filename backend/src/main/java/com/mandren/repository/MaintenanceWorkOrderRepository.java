package com.mandren.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.MaintenanceWorkOrder;
import com.mandren.entity.MaintenanceWorkOrderStatus;
import com.mandren.entity.MaintenanceWorkOrderType;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface MaintenanceWorkOrderRepository
        extends JpaRepository<MaintenanceWorkOrder, Long>, JpaSpecificationExecutor<MaintenanceWorkOrder> {

    Optional<MaintenanceWorkOrder> findByIdAndOrganizationId(Long id, Long organizationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select wo from MaintenanceWorkOrder wo where wo.id = :id and wo.organization.id = :orgId")
    Optional<MaintenanceWorkOrder> findForUpdate(@Param("id") Long id, @Param("orgId") Long orgId);

    boolean existsByMaintenancePlanIdAndScheduledDueDate(Long maintenancePlanId, LocalDate scheduledDueDate);

    boolean existsByOrganizationIdAndWorkOrderNumberIgnoreCase(Long organizationId, String workOrderNumber);

    boolean existsByOrganizationIdAndMaintenancePlanIdAndStatusIn(
            Long organizationId, Long maintenancePlanId, Collection<MaintenanceWorkOrderStatus> statuses);

    boolean existsByOrganizationIdAndEquipmentIdAndStatusIn(
            Long organizationId, Long equipmentId, Collection<MaintenanceWorkOrderStatus> statuses);

    long countByOrganizationIdAndStatus(Long organizationId, MaintenanceWorkOrderStatus status);

    List<MaintenanceWorkOrder> findByOrganizationIdAndEquipmentIdAndStatusOrderByActualEndAtDesc(
            Long organizationId, Long equipmentId, MaintenanceWorkOrderStatus status);

    @Query("""
            SELECT wo FROM MaintenanceWorkOrder wo
            JOIN FETCH wo.maintenancePlan
            WHERE wo.organization.id = :orgId
              AND wo.maintenancePlan IS NOT NULL
              AND wo.status IN :statuses
            """)
    List<MaintenanceWorkOrder> findByOrganizationIdAndStatusInAndMaintenancePlanNotNull(
            @Param("orgId") Long orgId,
            @Param("statuses") Collection<MaintenanceWorkOrderStatus> statuses);

    @Query("""
            SELECT wo FROM MaintenanceWorkOrder wo
            JOIN FETCH wo.equipment
            LEFT JOIN FETCH wo.rootBreakdownWorkOrder
            WHERE wo.organization.id = :orgId
              AND wo.maintenanceType = com.mandren.entity.MaintenanceWorkOrderType.BREAKDOWN
              AND wo.status <> com.mandren.entity.MaintenanceWorkOrderStatus.CANCELLED
            """)
    List<MaintenanceWorkOrder> findActiveBreakdownWorkOrders(@Param("orgId") Long orgId);

    List<MaintenanceWorkOrder> findByOrganizationIdAndEquipmentIdAndMaintenanceTypeAndStatusIn(
            Long organizationId,
            Long equipmentId,
            MaintenanceWorkOrderType maintenanceType,
            Collection<MaintenanceWorkOrderStatus> statuses);

    List<MaintenanceWorkOrder> findByOrganizationIdAndEquipmentIdAndMaintenanceTypeAndStatus(
            Long organizationId,
            Long equipmentId,
            MaintenanceWorkOrderType maintenanceType,
            MaintenanceWorkOrderStatus status);

    List<MaintenanceWorkOrder> findByOrganizationIdAndRootBreakdownWorkOrderId(
            Long organizationId, Long rootBreakdownWorkOrderId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(work_order_number FROM 5) AS INTEGER)), 0) "
            + "FROM maintenance_work_orders "
            + "WHERE organization_id = :orgId AND work_order_number ~ '^MWO-[0-9]+$'",
            nativeQuery = true)
    int findMaxWorkOrderNumberByOrganizationId(@Param("orgId") Long orgId);
}
