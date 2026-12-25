package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.EngineeringProject;
import com.mandren.entity.EngineeringProjectStatus;

import java.util.List;
import java.util.Optional;

@Repository
public interface EngineeringProjectRepository extends JpaRepository<EngineeringProject, Long> {

    List<EngineeringProject> findByOrganizationIdOrderByStartDateDescIdDesc(Long organizationId);

    List<EngineeringProject> findByOrganizationIdAndStatusOrderByStartDateDescIdDesc(
            Long organizationId, EngineeringProjectStatus status);

    Optional<EngineeringProject> findByIdAndOrganizationId(Long id, Long organizationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from EngineeringProject p where p.id = :id and p.organization.id = :orgId")
    Optional<EngineeringProject> findForUpdate(@Param("id") Long id, @Param("orgId") Long orgId);

    boolean existsByOrganizationIdAndProjectCodeIgnoreCase(Long organizationId, String projectCode);

    Optional<EngineeringProject> findTopByOrganizationIdAndProjectCodeStartingWithOrderByIdDesc(
            Long organizationId, String prefix);
}
