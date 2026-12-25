package com.mandren.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.MaintenanceWorkOrderSpare;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MaintenanceWorkOrderSpareRepository extends JpaRepository<MaintenanceWorkOrderSpare, Long> {
    @EntityGraph(attributePaths = {"item", "warehouse", "stockMovement", "stockMovement.bin"})
    List<MaintenanceWorkOrderSpare> findByWorkOrderIdOrderByIdAsc(Long workOrderId);

    Optional<MaintenanceWorkOrderSpare> findByWorkOrderIdAndRequestId(Long workOrderId, UUID requestId);
}
