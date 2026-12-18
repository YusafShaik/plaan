package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import si.plaan.entity.SubcontractReceipt;

import java.util.List;

public interface SubcontractReceiptRepository extends JpaRepository<SubcontractReceipt, Long> {
    List<SubcontractReceipt> findBySubcontractOrderIdOrderByIdAsc(Long subcontractOrderId);
}
