package com.mandren.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.ApprovalState;
import com.mandren.entity.GoodsReceipt;
import com.mandren.entity.GoodsReceiptStatus;

import java.util.List;
import java.util.Optional;

@Repository
public interface GoodsReceiptRepository extends JpaRepository<GoodsReceipt, Long>, JpaSpecificationExecutor<GoodsReceipt> {

    Optional<GoodsReceipt> findByIdAndOrganizationId(Long id, Long organizationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM GoodsReceipt g WHERE g.id = :id AND g.organization.id = :orgId")
    Optional<GoodsReceipt> findByIdAndOrganizationIdForUpdate(@Param("id") Long id, @Param("orgId") Long orgId);

    boolean existsByOrganizationIdAndGrnNumberIgnoreCase(Long organizationId, String grnNumber);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndStatus(Long organizationId, GoodsReceiptStatus status);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(grn_number FROM 5) AS INTEGER)), 0) FROM goods_receipts WHERE organization_id = :orgId AND grn_number ~ '^GRN-[0-9]+$'", nativeQuery = true)
    int findMaxGrnNumberByOrganizationId(@Param("orgId") Long orgId);

    List<GoodsReceipt> findByPurchaseOrderIdAndStatus(Long purchaseOrderId, GoodsReceiptStatus status);

    List<GoodsReceipt> findByPurchaseOrderIdInAndStatusAndApprovalState(
            List<Long> purchaseOrderIds,
            GoodsReceiptStatus status,
            ApprovalState approvalState
    );
}
