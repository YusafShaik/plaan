package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Lead;
import com.mandren.entity.LeadStage;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Optional;

@Repository
public interface LeadRepository extends JpaRepository<Lead, Long>, JpaSpecificationExecutor<Lead> {

    Optional<Lead> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndLeadCodeIgnoreCase(Long organizationId, String leadCode);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndStageNotIn(Long organizationId, Collection<LeadStage> stages);

    long countByOrganizationIdAndOwnerIdAndStageNotIn(Long organizationId, Long ownerId, Collection<LeadStage> stages);

    long countByOrganizationIdAndStageNotInAndNextFollowUpDateLessThanEqual(
            Long organizationId, Collection<LeadStage> stages, LocalDate date);

    long countByOrganizationIdAndOwnerIdAndStageNotInAndNextFollowUpDateLessThanEqual(
            Long organizationId, Long ownerId, Collection<LeadStage> stages, LocalDate date);

    long countByOrganizationIdAndStageNotInAndNextFollowUpDateBefore(
            Long organizationId, Collection<LeadStage> stages, LocalDate date);

    long countByOrganizationIdAndOwnerIdAndStageNotInAndNextFollowUpDateBefore(
            Long organizationId, Long ownerId, Collection<LeadStage> stages, LocalDate date);

    @Query("SELECT COALESCE(SUM(l.estimatedValue), 0) FROM Lead l WHERE l.organization.id = :orgId AND l.stage NOT IN :closedStages")
    BigDecimal sumEstimatedValueByOrganizationIdAndStageNotIn(
            @Param("orgId") Long orgId,
            @Param("closedStages") Collection<LeadStage> closedStages);

    @Query("SELECT COALESCE(SUM(l.estimatedValue), 0) FROM Lead l WHERE l.organization.id = :orgId AND l.owner.id = :ownerId AND l.stage NOT IN :closedStages")
    BigDecimal sumEstimatedValueByOrganizationIdAndOwnerIdAndStageNotIn(
            @Param("orgId") Long orgId,
            @Param("ownerId") Long ownerId,
            @Param("closedStages") Collection<LeadStage> closedStages);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(lead_code FROM 4) AS INTEGER)), 0) FROM leads WHERE organization_id = :orgId AND lead_code ~ '^LD-[0-9]+$'", nativeQuery = true)
    int findMaxLeadNumberByOrganizationId(@Param("orgId") Long orgId);
}
