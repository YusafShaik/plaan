package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.ProductionOrderOperation;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductionOrderOperationRepository extends JpaRepository<ProductionOrderOperation, Long> {

    List<ProductionOrderOperation> findByProductionOrderIdOrderBySequenceNoAsc(Long productionOrderId);

    Optional<ProductionOrderOperation> findByIdAndProductionOrder_Organization_Id(Long id, Long organizationId);

    List<ProductionOrderOperation> findByProductionOrder_Organization_Id(Long organizationId);
}
