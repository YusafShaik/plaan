package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Routing;
import com.mandren.entity.RoutingStatus;

import java.util.Optional;

@Repository
public interface RoutingRepository extends JpaRepository<Routing, Long>, JpaSpecificationExecutor<Routing> {

    Optional<Routing> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndRoutingCode(Long organizationId, String routingCode);

    boolean existsByOrganizationIdAndProductIdAndStatus(Long organizationId, Long productId, RoutingStatus status);

    boolean existsByOrganizationIdAndProductIdAndStatusAndIdNot(
            Long organizationId, Long productId, RoutingStatus status, Long id);

    Optional<Routing> findByOrganizationIdAndProductIdAndStatus(
            Long organizationId, Long productId, RoutingStatus status);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(routing_code FROM 5) AS INTEGER)), 0) " +
                   "FROM routings " +
                   "WHERE organization_id = :orgId AND routing_code ~ '^RTG-[0-9]+$'",
           nativeQuery = true)
    int findMaxRoutingNumberByOrganizationId(@Param("orgId") Long orgId);
}
