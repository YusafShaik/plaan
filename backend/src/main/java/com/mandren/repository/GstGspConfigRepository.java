package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.GstGspConfig;

import java.util.Optional;

public interface GstGspConfigRepository extends JpaRepository<GstGspConfig, Long> {
    Optional<GstGspConfig> findByOrganizationId(Long organizationId);
}
