package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.PriceList;

import java.util.List;
import java.util.Optional;

public interface PriceListRepository extends JpaRepository<PriceList, Long>, JpaSpecificationExecutor<PriceList> {

    Optional<PriceList> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndCodeIgnoreCase(Long organizationId, String code);

    List<PriceList> findByOrganizationIdAndActiveTrueOrderByNameAsc(Long organizationId);

    @Query(value = """
            SELECT COALESCE(MAX(CAST(SUBSTRING(code FROM '[0-9]+$') AS INTEGER)), 0)
            FROM price_lists
            WHERE organization_id = :orgId
              AND code ~ '^PL-[0-9]+$'
            """, nativeQuery = true)
    int findMaxCodeNumberByOrganizationId(@Param("orgId") Long orgId);
}
