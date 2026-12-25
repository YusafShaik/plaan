package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import com.mandren.entity.Item;

import java.util.Optional;

@Repository
public interface ItemRepository extends JpaRepository<Item, Long>, JpaSpecificationExecutor<Item> {

    Optional<Item> findByIdAndOrganizationId(Long id, Long organizationId);

    Optional<Item> findFirstByOrganizationIdAndBarcodeIgnoreCase(Long organizationId, String barcode);

    Optional<Item> findFirstByOrganizationIdAndItemCodeIgnoreCase(Long organizationId, String itemCode);

    java.util.List<Item> findTop20ByOrganizationIdAndItemCodeIgnoreCaseEndingWithOrderByIdAsc(Long organizationId, String suffix);

    boolean existsByOrganizationIdAndItemCodeIgnoreCase(Long organizationId, String itemCode);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndActive(Long organizationId, boolean active);

    java.util.List<Item> findByOrganizationIdAndActiveTrue(Long organizationId);

    long countByParentItemId(Long parentItemId);

    java.util.List<Item> findByOrganizationIdAndParentItemId(Long organizationId, Long parentItemId);
}
