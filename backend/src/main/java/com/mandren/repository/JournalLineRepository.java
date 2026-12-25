package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.JournalLine;

import java.time.LocalDate;
import java.util.List;

public interface JournalLineRepository extends JpaRepository<JournalLine, Long> {

    @Query("""
        SELECT l.glAccount.id, COALESCE(SUM(l.debitAmount), 0), COALESCE(SUM(l.creditAmount), 0)
        FROM JournalLine l
        WHERE l.journalEntry.organization.id = :orgId
          AND l.journalEntry.status = com.mandren.entity.JournalEntryStatus.POSTED
          AND l.journalEntry.entryDate >= :from
          AND l.journalEntry.entryDate <= :to
        GROUP BY l.glAccount.id
        """)
    List<Object[]> sumByAccountBetween(
            @Param("orgId") Long orgId,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to);

    @Query("""
        SELECT l.glAccount.id, COALESCE(SUM(l.debitAmount), 0), COALESCE(SUM(l.creditAmount), 0)
        FROM JournalLine l
        WHERE l.journalEntry.organization.id = :orgId
          AND l.journalEntry.status = com.mandren.entity.JournalEntryStatus.POSTED
          AND l.journalEntry.entryDate <= :asOf
        GROUP BY l.glAccount.id
        """)
    List<Object[]> sumByAccountAsOf(
            @Param("orgId") Long orgId,
            @Param("asOf") LocalDate asOf);

    @Query("""
        SELECT l FROM JournalLine l
        JOIN FETCH l.journalEntry e
        WHERE e.organization.id = :orgId
          AND e.status = com.mandren.entity.JournalEntryStatus.POSTED
          AND l.glAccount.id = :accountId
          AND e.entryDate >= :from
          AND e.entryDate <= :to
        ORDER BY e.entryDate ASC, e.id ASC, l.id ASC
        """)
    List<JournalLine> findLedgerLines(
            @Param("orgId") Long orgId,
            @Param("accountId") Long accountId,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to);
}
