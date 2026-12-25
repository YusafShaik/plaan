package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.OpeningStockItem;

import java.util.List;

@Repository
public interface OpeningStockItemRepository extends JpaRepository<OpeningStockItem, Long> {
    List<OpeningStockItem> findByOpeningStockId(Long openingStockId);
}
