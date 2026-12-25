package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.CycleCount;
import com.mandren.entity.CycleCountStatus;

import java.util.List;
import java.util.Optional;

@Repository
public interface CycleCountRepository extends JpaRepository<CycleCount, Long> {

    List<CycleCount> findByOrganizationIdOrderByCountDateDescIdDesc(Long organizationId);

    List<CycleCount> findByOrganizationIdAndStatusOrderByCountDateDescIdDesc(Long organizationId, CycleCountStatus status);

    Optional<CycleCount> findByIdAndOrganizationId(Long id, Long organizationId);

    boolean existsByOrganizationIdAndCountNumber(Long organizationId, String countNumber);

    Optional<CycleCount> findTopByOrganizationIdAndCountNumberStartingWithOrderByIdDesc(Long organizationId, String prefix);
}
