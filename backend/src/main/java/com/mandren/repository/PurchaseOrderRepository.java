package com.mandren.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.PurchaseOrder;
import com.mandren.entity.PurchaseOrderStatus;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long>, JpaSpecificationExecutor<PurchaseOrder> {

    Optional<PurchaseOrder> findByIdAndOrganizationId(Long id, Long organizationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PurchaseOrder p WHERE p.id = :id AND p.organization.id = :orgId")
    Optional<PurchaseOrder> findByIdAndOrganizationIdForUpdate(@Param("id") Long id, @Param("orgId") Long orgId);

    boolean existsByOrganizationIdAndPoNumberIgnoreCase(Long organizationId, String poNumber);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndStatus(Long organizationId, PurchaseOrderStatus status);

    List<PurchaseOrder> findByOrganizationIdAndStatusInOrderByCreatedAtDesc(Long organizationId, Collection<PurchaseOrderStatus> statuses);

    @Query("SELECT COALESCE(SUM(po.totalAmount), 0) FROM PurchaseOrder po WHERE po.organization.id = :orgId AND po.status <> com.mandren.entity.PurchaseOrderStatus.CANCELLED")
    BigDecimal sumTotalValueByOrganizationId(@Param("orgId") Long orgId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(po_number FROM 4) AS INTEGER)), 0) FROM purchase_orders WHERE organization_id = :orgId AND po_number ~ '^PO-[0-9]+$'", nativeQuery = true)
    int findMaxPoNumberByOrganizationId(@Param("orgId") Long orgId);

    List<PurchaseOrder> findByOrganizationIdAndProjectIdOrderByIdAsc(Long organizationId, Long projectId);

    List<PurchaseOrder> findByOrganizationIdAndSupplierId(Long organizationId, Long supplierId);

    List<PurchaseOrder> findByOrganizationIdAndStatus(Long organizationId, PurchaseOrderStatus status);
}
