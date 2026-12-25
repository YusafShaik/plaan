package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.CustomMetricDefinition;

import java.util.List;
import java.util.Optional;

@Repository
public interface CustomMetricDefinitionRepository extends JpaRepository<CustomMetricDefinition, Long> {

    List<CustomMetricDefinition> findByOrganizationIdOrderByIdAsc(Long organizationId);

    List<CustomMetricDefinition> findByOrganizationIdAndActiveTrueOrderByIdAsc(Long organizationId);

    Optional<CustomMetricDefinition> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndNameIgnoreCase(Long organizationId, String name);
}
