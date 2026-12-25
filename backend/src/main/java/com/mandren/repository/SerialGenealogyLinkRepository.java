package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.SerialGenealogyLink;

import java.util.List;

public interface SerialGenealogyLinkRepository extends JpaRepository<SerialGenealogyLink, Long> {

    List<SerialGenealogyLink> findByParentFgSerialIdOrderByIdAsc(Long parentFgSerialId);

    List<SerialGenealogyLink> findByComponentSerialIdOrderByIdAsc(Long componentSerialId);

    List<SerialGenealogyLink> findByOrganizationIdAndComponentLotCodeIgnoreCaseOrderByIdAsc(
            Long organizationId, String componentLotCode);

    List<SerialGenealogyLink> findByProductionOrderIdOrderByIdAsc(Long productionOrderId);
}
