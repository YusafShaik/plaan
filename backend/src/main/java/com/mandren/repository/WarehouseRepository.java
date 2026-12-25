package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Warehouse;

import java.util.List;
import java.util.Optional;

@Repository
public interface WarehouseRepository extends JpaRepository<Warehouse, Long>, JpaSpecificationExecutor<Warehouse> {

    Optional<Warehouse> findByIdAndOrganizationId(Long id, Long organizationId);

    Optional<Warehouse> findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(Long organizationId);

    boolean existsByOrganizationIdAndWarehouseCodeIgnoreCase(Long organizationId, String warehouseCode);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndActive(Long organizationId, boolean active);

    @Query("select w.warehouseCode from Warehouse w where w.organization.id = :orgId and lower(w.warehouseCode) like lower(concat(:prefix, '%'))")
    List<String> findCodesByOrganizationIdAndPrefix(
            @Param("orgId") Long orgId,
            @Param("prefix") String prefix);
}
