package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.JournalEntry;
import com.mandren.entity.JournalEntryStatus;
import com.mandren.entity.JournalSourceType;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface JournalEntryRepository extends JpaRepository<JournalEntry, Long> {

    Optional<JournalEntry> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndSourceTypeAndSourceId(
            Long organizationId, JournalSourceType sourceType, Long sourceId);

    List<JournalEntry> findByOrganizationIdAndEntryDateBetweenOrderByEntryDateDescIdDesc(
            Long organizationId, LocalDate from, LocalDate to);

    List<JournalEntry> findByOrganizationIdOrderByEntryDateDescIdDesc(Long organizationId);

    List<JournalEntry> findByOrganizationIdAndStatusOrderByEntryDateDescIdDesc(
            Long organizationId, JournalEntryStatus status);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(entry_number FROM 4) AS INTEGER)), 0) " +
                   "FROM journal_entries " +
                   "WHERE organization_id = :orgId AND entry_number ~ '^JV-[0-9]+$'",
           nativeQuery = true)
    int findMaxEntryNumberByOrganizationId(@Param("orgId") Long orgId);
}
