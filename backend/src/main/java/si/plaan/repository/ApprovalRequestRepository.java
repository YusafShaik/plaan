package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.ApprovalRequest;
import si.plaan.entity.ApprovalRequestStatus;

import java.util.List;
import java.util.Optional;

@Repository
public interface ApprovalRequestRepository extends JpaRepository<ApprovalRequest, Long> {

    Optional<ApprovalRequest> findByIdAndOrganizationId(Long id, Long organizationId);

    List<ApprovalRequest> findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(
            Long organizationId, ApprovalRequestStatus status);

    List<ApprovalRequest> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<ApprovalRequest> findByOrganizationIdAndEntityTypeAndEntityIdOrderByCreatedAtDescIdDesc(
            Long organizationId, ApprovalEntityType entityType, Long entityId);

    List<ApprovalRequest> findByOrganizationIdAndEntityTypeAndEntityIdAndStatus(
            Long organizationId, ApprovalEntityType entityType, Long entityId, ApprovalRequestStatus status);
}
