package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Supplier;

import java.util.List;
import java.util.Optional;

@Repository
public interface SupplierRepository extends JpaRepository<Supplier, Long>, JpaSpecificationExecutor<Supplier> {

    Optional<Supplier> findByIdAndOrganizationId(Long id, Long organizationId);

    Optional<Supplier> findFirstByOrganizationIdAndActiveTrueOrderByIdAsc(Long organizationId);

    boolean existsByOrganizationIdAndSupplierCodeIgnoreCase(Long organizationId, String supplierCode);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndActive(Long organizationId, boolean active);

    @Query("select s.supplierCode from Supplier s where s.organization.id = :orgId and lower(s.supplierCode) like lower(concat(:prefix, '%'))")
    List<String> findCodesByOrganizationIdAndPrefix(
            @Param("orgId") Long orgId,
            @Param("prefix") String prefix);
}
