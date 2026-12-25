package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.BomItem;

import java.util.List;

@Repository
public interface BomItemRepository extends JpaRepository<BomItem, Long> {

    List<BomItem> findByBomId(Long bomId);
}
