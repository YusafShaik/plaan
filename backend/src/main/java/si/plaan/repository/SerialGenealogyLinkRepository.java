package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import si.plaan.entity.SerialGenealogyLink;

import java.util.List;

public interface SerialGenealogyLinkRepository extends JpaRepository<SerialGenealogyLink, Long> {

    List<SerialGenealogyLink> findByParentFgSerialIdOrderByIdAsc(Long parentFgSerialId);

    List<SerialGenealogyLink> findByComponentSerialIdOrderByIdAsc(Long componentSerialId);

    List<SerialGenealogyLink> findByOrganizationIdAndComponentLotCodeIgnoreCaseOrderByIdAsc(
            Long organizationId, String componentLotCode);

    List<SerialGenealogyLink> findByProductionOrderIdOrderByIdAsc(Long productionOrderId);
}
