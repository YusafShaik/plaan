package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.EcoStatus;
import com.mandren.entity.EngineeringChangeOrder;

import java.util.List;
import java.util.Optional;

@Repository
public interface EngineeringChangeOrderRepository
        extends JpaRepository<EngineeringChangeOrder, Long>, JpaSpecificationExecutor<EngineeringChangeOrder> {

    Optional<EngineeringChangeOrder> findByIdAndOrganizationId(Long id, Long organizationId);

    List<EngineeringChangeOrder> findByOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<EngineeringChangeOrder> findByOrganizationIdAndStatusOrderByCreatedAtDescIdDesc(Long organizationId, EcoStatus status);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(eco_number FROM 5) AS INTEGER)), 0) " +
                   "FROM engineering_change_orders " +
                   "WHERE organization_id = :orgId AND eco_number ~ '^ECO-[0-9]+$'",
           nativeQuery = true)
    int findMaxEcoNumberByOrganizationId(@Param("orgId") Long orgId);
}
