package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import com.mandren.entity.PriceListItem;

import java.util.Optional;

public interface PriceListItemRepository extends JpaRepository<PriceListItem, Long> {

    @Query("""
            SELECT i FROM PriceListItem i
            WHERE i.priceList.id = :priceListId
              AND i.item.id = :itemId
              AND i.priceList.organization.id = :orgId
            """)
    Optional<PriceListItem> findByOrgAndPriceListAndItem(
            @Param("orgId") Long orgId,
            @Param("priceListId") Long priceListId,
            @Param("itemId") Long itemId);
}
