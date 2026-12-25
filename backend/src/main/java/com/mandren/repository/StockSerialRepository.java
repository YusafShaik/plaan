package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.StockSerial;
import com.mandren.entity.StockSerialStatus;

import java.util.List;
import java.util.Optional;

public interface StockSerialRepository extends JpaRepository<StockSerial, Long> {

    Optional<StockSerial> findByOrganizationIdAndItemIdAndSerialNumberIgnoreCase(
            Long organizationId, Long itemId, String serialNumber);

    List<StockSerial> findByOrganizationIdAndSerialNumberIgnoreCaseOrderByIdAsc(
            Long organizationId, String serialNumber);

    List<StockSerial> findByOrganizationIdAndItemIdAndStatusOrderBySerialNumberAsc(
            Long organizationId, Long itemId, StockSerialStatus status);

    List<StockSerial> findByOrganizationIdAndItemIdAndWarehouseIdAndStatusOrderBySerialNumberAsc(
            Long organizationId, Long itemId, Long warehouseId, StockSerialStatus status);

    List<StockSerial> findByOrganizationIdAndConsumedMoIdOrderByIdAsc(Long organizationId, Long consumedMoId);

    List<StockSerial> findByOrganizationIdAndSourceMoIdOrderByIdAsc(Long organizationId, Long sourceMoId);

    List<StockSerial> findByOrganizationIdAndLotCodeIgnoreCaseOrderByIdAsc(Long organizationId, String lotCode);

    List<StockSerial> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);
}
