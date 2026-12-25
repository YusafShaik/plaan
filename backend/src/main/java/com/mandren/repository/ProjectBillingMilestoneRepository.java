package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.ProjectBillingMilestone;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProjectBillingMilestoneRepository extends JpaRepository<ProjectBillingMilestone, Long> {

    List<ProjectBillingMilestone> findByProjectIdOrderBySequenceNoAscIdAsc(Long projectId);

    Optional<ProjectBillingMilestone> findByIdAndProjectId(Long id, Long projectId);
}
