package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.PurchaseDebitNote;

import java.util.List;
import java.util.Optional;

public interface PurchaseDebitNoteRepository extends JpaRepository<PurchaseDebitNote, Long> {

    Optional<PurchaseDebitNote> findByIdAndOrganizationId(Long id, Long organizationId);

    List<PurchaseDebitNote> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(debit_note_number FROM 5) AS INTEGER)), 0) " +
                   "FROM purchase_debit_notes " +
                   "WHERE organization_id = :orgId AND debit_note_number ~ '^PDN-[0-9]+$'",
           nativeQuery = true)
    int findMaxDebitNoteNumberByOrganizationId(@Param("orgId") Long orgId);
}
