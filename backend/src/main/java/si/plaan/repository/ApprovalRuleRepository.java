package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.ApprovalRule;

import java.util.List;
import java.util.Optional;

@Repository
public interface ApprovalRuleRepository extends JpaRepository<ApprovalRule, Long> {

    List<ApprovalRule> findByOrganizationIdOrderByEntityTypeAscPriorityAscIdAsc(Long organizationId);

    List<ApprovalRule> findByOrganizationIdAndEntityTypeAndActiveTrueOrderByPriorityAscIdAsc(
            Long organizationId, ApprovalEntityType entityType);

    Optional<ApprovalRule> findByIdAndOrganizationId(Long id, Long organizationId);
}
