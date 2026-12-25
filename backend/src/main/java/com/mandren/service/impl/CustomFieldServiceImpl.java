package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.SaveCustomFieldRequest;
import com.mandren.dto.response.CustomFieldDefinitionResponse;
import com.mandren.entity.CustomFieldDefinition;
import com.mandren.entity.Organization;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.CustomFieldDefinitionRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.CustomFieldService;
import com.mandren.service.OrganizationConfigService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class CustomFieldServiceImpl implements CustomFieldService {

    private static final Set<String> VALID_ENTITIES = Set.of("ITEM", "CUSTOMER", "LEAD", "PURCHASE_ORDER", "SALES_ORDER");
    private static final Set<String> VALID_TYPES = Set.of("TEXT", "NUMBER", "DATE", "SELECT", "BOOLEAN");
    private static final Pattern KEY_PATTERN = Pattern.compile("^[a-z][a-z0-9_]{1,59}$");

    private final CustomFieldDefinitionRepository repository;
    private final OrganizationRepository organizationRepository;
    private final OrganizationConfigService organizationConfigService;

    @Override
    @Transactional(readOnly = true)
    public List<CustomFieldDefinitionResponse> getDefinitions(Long orgId, String entityType) {
        if (entityType != null && !entityType.isBlank()) {
            String normalizedEntity = entityType.trim().toUpperCase();
            return repository.findByOrganizationIdAndEntityTypeAndActiveTrueOrderByDisplayOrderAscIdAsc(
                            orgId, normalizedEntity).stream()
                    .map(this::map)
                    .toList();
        }
        return repository.findByOrganizationIdOrderByEntityTypeAscDisplayOrderAscIdAsc(orgId).stream()
                .map(this::map)
                .toList();
    }

    @Override
    @Transactional
    public CustomFieldDefinitionResponse createDefinition(Long orgId, SaveCustomFieldRequest request, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        String entity = normalizeEntity(request.entityType());
        String key = normalizeKey(request.fieldKey());
        if (repository.existsByOrganizationIdAndEntityTypeAndFieldKeyIgnoreCase(orgId, entity, key)) {
            throw new IllegalArgumentException("Custom field key '" + key + "' already exists on " + entity);
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        CustomFieldDefinition def = CustomFieldDefinition.builder()
                .organization(org)
                .entityType(entity)
                .fieldKey(key)
                .build();
        applyFields(def, request);
        return map(repository.save(def));
    }

    @Override
    @Transactional
    public CustomFieldDefinitionResponse updateDefinition(Long orgId, Long id, SaveCustomFieldRequest request, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        CustomFieldDefinition def = repository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Custom field not found with id: " + id));
        applyFields(def, request);
        return map(repository.save(def));
    }

    @Override
    @Transactional
    public void deleteDefinition(Long orgId, Long id, boolean isPlatformAdmin) {
        ensureCanConfigure(orgId, isPlatformAdmin);
        CustomFieldDefinition def = repository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Custom field not found with id: " + id));
        repository.delete(def);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> validateAndNormalize(Long orgId, String entityType, Map<String, Object> incoming) {
        List<CustomFieldDefinition> defs = repository
                .findByOrganizationIdAndEntityTypeAndActiveTrueOrderByDisplayOrderAscIdAsc(orgId, entityType);
        Map<String, Object> cleaned = new LinkedHashMap<>();
        if (incoming != null) {
            cleaned.putAll(incoming);
        }
        for (CustomFieldDefinition def : defs) {
            Object raw = cleaned.get(def.getFieldKey());
            boolean missing = raw == null || String.valueOf(raw).isBlank();
            if (def.isRequired() && missing) {
                throw new IllegalArgumentException("Custom field '" + def.getLabel() + "' is required");
            }
            if (missing) {
                cleaned.remove(def.getFieldKey());
                continue;
            }
            String str = String.valueOf(raw).trim();
            switch (def.getFieldType()) {
                case "NUMBER" -> {
                    try {
                        cleaned.put(def.getFieldKey(), new BigDecimal(str));
                    } catch (NumberFormatException ex) {
                        throw new IllegalArgumentException("Custom field '" + def.getLabel() + "' must be a valid number");
                    }
                }
                case "DATE" -> {
                    try {
                        LocalDate.parse(str);
                        cleaned.put(def.getFieldKey(), str);
                    } catch (Exception ex) {
                        throw new IllegalArgumentException("Custom field '" + def.getLabel() + "' must be an ISO date (YYYY-MM-DD)");
                    }
                }
                case "BOOLEAN" -> cleaned.put(def.getFieldKey(), Boolean.parseBoolean(str));
                case "SELECT" -> {
                    if (def.getOptions() != null && !def.getOptions().isEmpty() && !def.getOptions().contains(str)) {
                        throw new IllegalArgumentException("Invalid option '" + str + "' for '" + def.getLabel() + "'");
                    }
                    cleaned.put(def.getFieldKey(), str);
                }
                default -> cleaned.put(def.getFieldKey(), str);
            }
        }
        return cleaned;
    }

    private void applyFields(CustomFieldDefinition def, SaveCustomFieldRequest req) {
        String fieldType = req.fieldType().trim().toUpperCase();
        if (!VALID_TYPES.contains(fieldType)) {
            throw new IllegalArgumentException("Invalid fieldType: " + fieldType);
        }
        def.setLabel(req.label().trim());
        def.setFieldType(fieldType);
        def.setOptions(req.options() != null
                ? req.options().stream().filter(o -> o != null && !o.isBlank()).map(String::trim).toList()
                : new ArrayList<>());
        def.setRequired(Boolean.TRUE.equals(req.required()));
        def.setShowInTable(Boolean.TRUE.equals(req.showInTable()));
        def.setActive(req.active() == null || req.active());
        def.setDisplayOrder(req.displayOrder() != null ? req.displayOrder() : 0);
    }

    private String normalizeEntity(String entityType) {
        String upper = entityType.trim().toUpperCase();
        if (!VALID_ENTITIES.contains(upper)) {
            throw new IllegalArgumentException("Unsupported entityType: " + upper);
        }
        return upper;
    }

    private String normalizeKey(String key) {
        String clean = key.trim().toLowerCase().replaceAll("[^a-z0-9_]", "_");
        if (!KEY_PATTERN.matcher(clean).matches()) {
            throw new IllegalArgumentException("Field key must start with a letter and use lowercase letters/digits/underscores (2-60 chars)");
        }
        return clean;
    }

    private void ensureCanConfigure(Long orgId, boolean isPlatformAdmin) {
        if (isPlatformAdmin) return;
        if (!organizationConfigService.getConfig(orgId).allowOrgAdminCustomization()) {
            throw new AccessDeniedException("Custom field customization is managed by the Platform Administrator.");
        }
    }

    private CustomFieldDefinitionResponse map(CustomFieldDefinition d) {
        return new CustomFieldDefinitionResponse(
                d.getId(),
                d.getEntityType(),
                d.getFieldKey(),
                d.getLabel(),
                d.getFieldType(),
                d.getOptions(),
                d.isRequired(),
                d.isShowInTable(),
                d.isActive(),
                d.getDisplayOrder()
        );
    }
}
