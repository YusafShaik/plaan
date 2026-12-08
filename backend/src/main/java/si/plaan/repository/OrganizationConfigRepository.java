package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import si.plaan.entity.OrganizationConfig;

import java.util.Optional;

@Repository
public interface OrganizationConfigRepository extends JpaRepository<OrganizationConfig, Long> {

    Optional<OrganizationConfig> findByOrganizationId(Long organizationId);
}
