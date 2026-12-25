package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.ItemTypeRequest;
import com.mandren.dto.response.ItemTypeResponse;
import com.mandren.entity.ItemType;
import com.mandren.entity.Organization;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.ItemTypeRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.ItemTypeService;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class ItemTypeServiceImpl implements ItemTypeService {

    private final ItemTypeRepository itemTypeRepository;
    private final OrganizationRepository organizationRepository;

    @Override
    @Transactional(readOnly = true)
    public List<ItemTypeResponse> getItemTypes(Long orgId) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        return itemTypeRepository.findByOrganizationIdOrderByNameAsc(orgId)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public ItemTypeResponse createItemType(Long orgId, ItemTypeRequest request) {
        if (orgId == null) {
            throw new org.springframework.security.access.AccessDeniedException("Organization context required");
        }
        String trimmedName = request.name().trim();

        if (itemTypeRepository.existsByOrganizationIdAndNameIgnoreCase(orgId, trimmedName)) {
            throw new IllegalArgumentException("Item type '" + trimmedName + "' already exists in this organization");
        }

        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        ItemType itemType = ItemType.builder()
                .organization(org)
                .name(trimmedName)
                .description(request.description() != null ? request.description().trim() : null)
                .build();

        ItemType saved = itemTypeRepository.save(itemType);
        log.info("Created item type '{}' for organization id {}", saved.getName(), orgId);

        return mapToResponse(saved);
    }

    private ItemTypeResponse mapToResponse(ItemType type) {
        return new ItemTypeResponse(
                type.getId(),
                type.getName(),
                type.getDescription()
        );
    }
}
