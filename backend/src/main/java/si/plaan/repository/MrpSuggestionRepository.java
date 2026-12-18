package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import si.plaan.entity.MrpSuggestion;

import java.util.List;
import java.util.Optional;

@Repository
public interface MrpSuggestionRepository extends JpaRepository<MrpSuggestion, Long> {

    List<MrpSuggestion> findByMrpRunIdOrderBySuggestionTypeAscSuggestedOrderDateAscIdAsc(Long mrpRunId);

    Optional<MrpSuggestion> findByIdAndOrganizationId(Long id, Long organizationId);
}
