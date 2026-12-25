package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.SubscriptionPlan;

import java.util.List;
import java.util.Optional;

public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlan, Long> {
    Optional<SubscriptionPlan> findByCodeIgnoreCase(String code);
    List<SubscriptionPlan> findByActiveTrueOrderByMaxUsersAsc();
}
