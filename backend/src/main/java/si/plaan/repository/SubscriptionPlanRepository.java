package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import si.plaan.entity.SubscriptionPlan;

import java.util.List;
import java.util.Optional;

public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlan, Long> {
    Optional<SubscriptionPlan> findByCodeIgnoreCase(String code);
    List<SubscriptionPlan> findByActiveTrueOrderByMaxUsersAsc();
}
