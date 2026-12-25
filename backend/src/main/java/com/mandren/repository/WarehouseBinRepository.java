package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.WarehouseBin;

import java.util.List;
import java.util.Optional;

@Repository
public interface WarehouseBinRepository extends JpaRepository<WarehouseBin, Long> {

    List<WarehouseBin> findByOrganizationIdOrderByWarehouseIdAscZoneAscRackAscBinCodeAsc(Long organizationId);

    List<WarehouseBin> findByOrganizationIdAndWarehouseIdOrderByZoneAscRackAscBinCodeAsc(Long organizationId, Long warehouseId);

    List<WarehouseBin> findByOrganizationIdAndWarehouseIdAndActiveTrueOrderByZoneAscRackAscBinCodeAsc(
            Long organizationId, Long warehouseId);

    List<WarehouseBin> findByOrganizationIdAndWarehouseIdAndZoneIgnoreCaseOrderByRackAscBinCodeAsc(
            Long organizationId, Long warehouseId, String zone);

    Optional<WarehouseBin> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByWarehouseIdAndBinCodeIgnoreCase(Long warehouseId, String binCode);

    boolean existsByWarehouseIdAndBinCodeIgnoreCaseAndIdNot(Long warehouseId, String binCode, Long id);
}
