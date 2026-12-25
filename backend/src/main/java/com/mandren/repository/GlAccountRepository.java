package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.GlAccount;

import java.util.List;
import java.util.Optional;

public interface GlAccountRepository extends JpaRepository<GlAccount, Long> {

    Optional<GlAccount> findByIdAndOrganizationId(Long id, Long organizationId);

    Optional<GlAccount> findByOrganizationIdAndSystemCode(Long organizationId, String systemCode);

    Optional<GlAccount> findByOrganizationIdAndAccountCodeIgnoreCase(Long organizationId, String accountCode);

    boolean existsByOrganizationIdAndAccountCodeIgnoreCase(Long organizationId, String accountCode);

    List<GlAccount> findByOrganizationIdOrderByAccountCodeAsc(Long organizationId);

    long countByOrganizationId(Long organizationId);
}
