package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Quotation;
import com.mandren.entity.QuotationStatus;

import java.math.BigDecimal;
import java.util.Optional;

@Repository
public interface QuotationRepository extends JpaRepository<Quotation, Long>, JpaSpecificationExecutor<Quotation> {

    Optional<Quotation> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndQuoteNumberIgnoreCaseAndRevisionNumber(
            Long organizationId, String quoteNumber, Integer revisionNumber);

    @Query("SELECT COALESCE(MAX(q.revisionNumber), 0) FROM Quotation q WHERE q.organization.id = :orgId AND UPPER(q.quoteNumber) = UPPER(:quoteNumber)")
    int findMaxRevisionForQuoteNumber(@Param("orgId") Long orgId, @Param("quoteNumber") String quoteNumber);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(quote_number FROM 4) AS INTEGER)), 0) FROM quotations WHERE organization_id = :orgId AND quote_number ~ '^QT-[0-9]+$'", nativeQuery = true)
    int findMaxQuoteNumberByOrganizationId(@Param("orgId") Long orgId);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndStatus(Long organizationId, QuotationStatus status);

    @Query("SELECT COALESCE(SUM(q.totalAmount), 0) FROM Quotation q WHERE q.organization.id = :orgId AND q.status IN (com.mandren.entity.QuotationStatus.DRAFT, com.mandren.entity.QuotationStatus.SENT, com.mandren.entity.QuotationStatus.ACCEPTED)")
    BigDecimal sumOpenPipelineValueByOrganizationId(@Param("orgId") Long orgId);

    java.util.List<Quotation> findByOrganizationIdAndCustomerId(Long organizationId, Long customerId);
}
