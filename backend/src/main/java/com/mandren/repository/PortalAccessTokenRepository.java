package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.PortalAccessToken;

import java.util.List;
import java.util.Optional;

public interface PortalAccessTokenRepository extends JpaRepository<PortalAccessToken, Long> {
    Optional<PortalAccessToken> findByTokenHash(String tokenHash);
    List<PortalAccessToken> findByOrganizationIdOrderByCreatedAtDesc(Long organizationId);
    Optional<PortalAccessToken> findByIdAndOrganizationId(Long id, Long organizationId);
}
