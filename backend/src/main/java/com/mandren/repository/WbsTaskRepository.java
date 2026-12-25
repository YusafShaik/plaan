package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.WbsTask;

import java.util.List;
import java.util.Optional;

@Repository
public interface WbsTaskRepository extends JpaRepository<WbsTask, Long> {

    List<WbsTask> findByProjectIdOrderBySortOrderAscIdAsc(Long projectId);

    Optional<WbsTask> findByIdAndProjectId(Long id, Long projectId);

    boolean existsByProjectIdAndWbsCodeIgnoreCase(Long projectId, String wbsCode);
}
