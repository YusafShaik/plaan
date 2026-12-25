package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.SalesCreditNote;

import java.util.Optional;

public interface SalesCreditNoteRepository
        extends JpaRepository<SalesCreditNote, Long>, JpaSpecificationExecutor<SalesCreditNote> {

    Optional<SalesCreditNote> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndCreditNoteNumberIgnoreCase(Long organizationId, String creditNoteNumber);

    @Query(value = """
            SELECT COALESCE(MAX(CAST(SUBSTRING(scn.credit_note_number FROM '[0-9]+$') AS INTEGER)), 0)
            FROM sales_credit_notes scn
            WHERE scn.organization_id = :orgId
              AND scn.credit_note_number ~ '^SCN-[0-9]+$'
            """, nativeQuery = true)
    int findMaxCreditNoteNumberByOrganizationId(@Param("orgId") Long orgId);

    java.util.List<SalesCreditNote> findByOrganizationIdAndStatusAndCreditNoteDateBetween(
            Long organizationId, com.mandren.entity.SalesCreditNoteStatus status, java.time.LocalDate start, java.time.LocalDate end);
}
