package si.plaan.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import si.plaan.entity.WorkCenterCalendar;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkCenterCalendarRepository extends JpaRepository<WorkCenterCalendar, Long> {

    List<WorkCenterCalendar> findByOrganizationIdAndActiveTrueOrderByStartAtAscIdAsc(Long organizationId);

    Optional<WorkCenterCalendar> findByIdAndOrganizationId(Long id, Long organizationId);
}
