package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.SalesInvoice;
import com.mandren.entity.SalesInvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface SalesInvoiceRepository extends JpaRepository<SalesInvoice, Long>, JpaSpecificationExecutor<SalesInvoice> {

    Optional<SalesInvoice> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndInvoiceNumberIgnoreCase(Long organizationId, String invoiceNumber);

    boolean existsByOrganizationIdAndDispatchOrderIdAndStatus(Long organizationId, Long dispatchOrderId, SalesInvoiceStatus status);

    boolean existsByOrganizationIdAndDispatchOrderIdAndStatusAndIdNot(
            Long organizationId, Long dispatchOrderId, SalesInvoiceStatus status, Long id);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndStatus(Long organizationId, SalesInvoiceStatus status);

    @Query("SELECT COALESCE(SUM(si.totalAmount), 0) FROM SalesInvoice si WHERE si.organization.id = :orgId AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED")
    BigDecimal sumTotalReceivableByOrganizationId(@Param("orgId") Long orgId);

    @Query("""
            SELECT COALESCE(SUM(si.totalAmount), 0) FROM SalesInvoice si
            WHERE si.organization.id = :orgId
              AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED
              AND si.invoiceDate >= :from
              AND si.invoiceDate <= :to
            """)
    BigDecimal sumPostedTotalBetween(
            @Param("orgId") Long orgId,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to);

    @Query("""
            SELECT YEAR(si.invoiceDate), MONTH(si.invoiceDate), COALESCE(SUM(si.totalAmount), 0)
            FROM SalesInvoice si
            WHERE si.organization.id = :orgId
              AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED
              AND si.invoiceDate >= :from
              AND si.invoiceDate <= :to
            GROUP BY YEAR(si.invoiceDate), MONTH(si.invoiceDate)
            """)
    List<Object[]> sumPostedTotalGroupedByMonth(
            @Param("orgId") Long orgId,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to);

    @Query("""
            SELECT si.invoiceDate, SUM(si.totalAmount) FROM SalesInvoice si
            WHERE si.organization.id = :orgId
              AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED
              AND si.invoiceDate BETWEEN :from AND :to
            GROUP BY si.invoiceDate
            """)
    List<Object[]> sumPostedTotalGroupedByDay(
            @Param("orgId") Long orgId,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to);

    @Query("SELECT COALESCE(SUM(si.outstandingAmount), 0) FROM SalesInvoice si WHERE si.organization.id = :orgId AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED")
    BigDecimal sumOutstandingReceivableByOrganizationId(@Param("orgId") Long orgId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_number FROM 4) AS INTEGER)), 0) FROM sales_invoices WHERE organization_id = :orgId AND invoice_number ~ '^SI-[0-9]+$'", nativeQuery = true)
    int findMaxInvoiceNumberByOrganizationId(@Param("orgId") Long orgId);

    List<SalesInvoice> findByOrganizationIdAndDispatchOrderId(Long organizationId, Long dispatchOrderId);

    @Query("""
            SELECT si FROM SalesInvoice si
            JOIN FETCH si.customer
            WHERE si.organization.id = :orgId
              AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED
              AND si.outstandingAmount > 0
            ORDER BY si.invoiceDate DESC, si.id DESC
            """)
    List<SalesInvoice> findPostedOutstandingByOrganizationId(@Param("orgId") Long orgId);

    @Query("""
            SELECT si FROM SalesInvoice si
            WHERE si.organization.id = :orgId
              AND si.customer.id = :customerId
              AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED
              AND si.outstandingAmount > 0
            ORDER BY si.invoiceDate ASC, si.id ASC
            """)
    List<SalesInvoice> findPostedOutstandingByOrganizationIdAndCustomerId(
            @Param("orgId") Long orgId,
            @Param("customerId") Long customerId);

    @Query("""
            SELECT COALESCE(SUM(si.totalAmount), 0) FROM SalesInvoice si
            WHERE si.organization.id = :orgId
              AND si.salesOrder.id = :salesOrderId
              AND si.status = com.mandren.entity.SalesInvoiceStatus.POSTED
            """)
    BigDecimal sumPostedTotalByOrganizationIdAndSalesOrderId(
            @Param("orgId") Long orgId,
            @Param("salesOrderId") Long salesOrderId);

    List<SalesInvoice> findByOrganizationIdAndProjectIdOrderByIdAsc(Long organizationId, Long projectId);

    List<SalesInvoice> findByOrganizationIdAndStatusAndInvoiceDateBetween(
            Long organizationId, SalesInvoiceStatus status, java.time.LocalDate start, java.time.LocalDate end);

    List<SalesInvoice> findByOrganizationIdAndCustomerIdAndStatus(
            Long organizationId, Long customerId, SalesInvoiceStatus status);

    List<SalesInvoice> findByOrganizationIdAndStatus(Long organizationId, SalesInvoiceStatus status);
}
