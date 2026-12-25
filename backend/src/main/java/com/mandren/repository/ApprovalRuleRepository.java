package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRule;

import java.util.List;
import java.util.Optional;

@Repository
public interface ApprovalRuleRepository extends JpaRepository<ApprovalRule, Long> {

    List<ApprovalRule> findByOrganizationIdOrderByEntityTypeAscPriorityAscIdAsc(Long organizationId);

    List<ApprovalRule> findByOrganizationIdAndEntityTypeAndActiveTrueOrderByPriorityAscIdAsc(
            Long organizationId, ApprovalEntityType entityType);

    Optional<ApprovalRule> findByIdAndOrganizationId(Long id, Long organizationId);
}
