package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.CustomFieldDefinition;

import java.util.List;
import java.util.Optional;

@Repository
public interface CustomFieldDefinitionRepository extends JpaRepository<CustomFieldDefinition, Long> {

    List<CustomFieldDefinition> findByOrganizationIdOrderByEntityTypeAscDisplayOrderAscIdAsc(Long organizationId);

    List<CustomFieldDefinition> findByOrganizationIdAndEntityTypeAndActiveTrueOrderByDisplayOrderAscIdAsc(
            Long organizationId, String entityType);

    Optional<CustomFieldDefinition> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndEntityTypeAndFieldKeyIgnoreCase(
            Long organizationId, String entityType, String fieldKey);
}
