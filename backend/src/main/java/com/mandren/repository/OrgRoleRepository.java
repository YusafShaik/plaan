package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.OrgRole;

import java.util.List;
import java.util.Optional;

@Repository
public interface OrgRoleRepository extends JpaRepository<OrgRole, Long> {

    List<OrgRole> findByOrganizationIdOrderByNameAsc(Long organizationId);

    Optional<OrgRole> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndNameIgnoreCase(Long organizationId, String name);

    boolean existsByOrganizationIdAndNameIgnoreCaseAndIdNot(Long organizationId, String name, Long id);
}
