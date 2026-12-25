package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Role;
import com.mandren.entity.User;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    
    @Query("SELECT u FROM User u JOIN FETCH u.organization LEFT JOIN FETCH u.orgRole WHERE u.email = :email")
    Optional<User> findByEmailWithOrganization(@Param("email") String email);

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByRole(Role role);

    List<User> findByOrganizationId(Long organizationId);

    @Query("SELECT u FROM User u LEFT JOIN FETCH u.orgRole WHERE u.organization.id = :orgId ORDER BY u.fullName ASC")
    List<User> findByOrganizationIdWithRoleOrderByFullNameAsc(@Param("orgId") Long orgId);

    Optional<User> findByIdAndOrganizationId(Long id, Long organizationId);

    long countByOrganizationIdAndOrgRoleId(Long organizationId, Long orgRoleId);

    long countByOrganizationIdAndActiveTrue(Long organizationId);

    List<User> findByOrganizationIdAndActiveTrueOrderByFullNameAsc(Long organizationId);

    Optional<User> findFirstByOrganizationIdAndRoleIn(Long organizationId, List<Role> roles);

    List<User> findByOrganizationIdInAndRoleIn(List<Long> organizationIds, List<Role> roles);
}
