package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.UpdateOrganizationConfigRequest;
import com.mandren.dto.response.OrganizationConfigResponse;
import com.mandren.entity.Organization;
import com.mandren.entity.OrganizationConfig;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.OrganizationConfigRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.service.OrganizationConfigService;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class OrganizationConfigServiceImpl implements OrganizationConfigService {

    public static final Set<String> ALL_MODULES = Set.of(
            "DASHBOARD", "MASTER_DATA", "CRM", "PROCUREMENT", "INVENTORY",
            "MANUFACTURING", "QUALITY", "SALES", "DISPATCH", "FINANCE",
            "MAINTENANCE", "REPORTS"
    );

    private static final Set<String> CORE_MODULES = Set.of("DASHBOARD", "MASTER_DATA");

    private final OrganizationConfigRepository configRepository;
    private final OrganizationRepository organizationRepository;

    @Override
    @Transactional
    public OrganizationConfigResponse getConfig(Long orgId) {
        OrganizationConfig config = getOrCreate(orgId);
        if (config.getWorkspaceSettings() == null) {
            config.setWorkspaceSettings(OrganizationConfig.WorkspaceSettings.defaults());
            config = configRepository.save(config);
        }
        return mapToResponse(config);
    }

    @Override
    @Transactional
    public OrganizationConfigResponse updateConfig(
            Long orgId,
            UpdateOrganizationConfigRequest request,
            boolean isPlatformAdmin) {
        OrganizationConfig config = getOrCreate(orgId);

        boolean touchesFlowCustomization = request.flowPreset() != null
                || request.enabledModules() != null
                || request.flowPolicies() != null
                || request.flowGraph() != null
                || request.allowOrgAdminCustomization() != null;

        if (!isPlatformAdmin && touchesFlowCustomization && !config.isAllowOrgAdminCustomization()) {
            throw new AccessDeniedException("Organization customization is managed by the Platform Administrator.");
        }

        if (isPlatformAdmin && request.allowOrgAdminCustomization() != null) {
            config.setAllowOrgAdminCustomization(request.allowOrgAdminCustomization());
        }

        if (request.flowPreset() != null && !request.flowPreset().isBlank()) {
            String preset = request.flowPreset().trim().toUpperCase();
            config.setFlowPreset(preset);
            if (!"CUSTOM".equals(preset) && request.enabledModules() == null) {
                applyPresetDefaults(config, preset);
            }
        }

        if (request.enabledModules() != null) {
            Set<String> normalized = normalizeModules(request.enabledModules());
            config.setEnabledModules(normalized);
        }

        if (request.flowPolicies() != null) {
            OrganizationConfig.FlowPolicies p = request.flowPolicies();
            String creditMode = p.getCreditCheckMode() != null
                    ? p.getCreditCheckMode().trim().toUpperCase()
                    : "WARN";
            if (!Set.of("NONE", "WARN", "BLOCK").contains(creditMode)) {
                throw new IllegalArgumentException("Invalid creditCheckMode: " + creditMode);
            }
            String lotTracking = p.getLotTracking() != null
                    ? p.getLotTracking().trim().toUpperCase()
                    : "NONE";
            if (!Set.of("NONE", "OPTIONAL", "REQUIRED").contains(lotTracking)) {
                throw new IllegalArgumentException("Invalid lotTracking: " + lotTracking);
            }
            config.setFlowPolicies(OrganizationConfig.FlowPolicies.builder()
                    .incomingQcRequired(p.isIncomingQcRequired() && config.getEnabledModules().contains("QUALITY"))
                    .finishedGoodsQcRequired(p.isFinishedGoodsQcRequired() && config.getEnabledModules().contains("QUALITY"))
                    .dispatchRequired(p.isDispatchRequired() && config.getEnabledModules().contains("DISPATCH"))
                    .creditCheckMode(creditMode)
                    .lotTracking(lotTracking)
                    .build());
        }

        if (request.flowGraph() != null) {
            config.setFlowGraph(new LinkedHashMap<>(request.flowGraph()));
        }

        if (request.workspaceSettings() != null) {
            config.setWorkspaceSettings(normalizeWorkspaceSettings(request.workspaceSettings()));
        }

        OrganizationConfig saved = configRepository.save(config);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public OrganizationConfigResponse applyPreset(
            Long orgId,
            String preset,
            boolean allowOrgAdminCustomization) {
        OrganizationConfig config = getOrCreate(orgId);
        String normalizedPreset = preset != null && !preset.isBlank()
                ? preset.trim().toUpperCase()
                : "FULL_MANUFACTURING";
        config.setFlowPreset(normalizedPreset);
        config.setAllowOrgAdminCustomization(allowOrgAdminCustomization);
        applyPresetDefaults(config, normalizedPreset);
        return mapToResponse(configRepository.save(config));
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isModuleEnabled(Long orgId, String moduleKey) {
        if (orgId == null || CORE_MODULES.contains(moduleKey)) {
            return true;
        }
        return configRepository.findByOrganizationId(orgId)
                .map(cfg -> cfg.getEnabledModules().contains(moduleKey))
                .orElse(true);
    }

    @Override
    @Transactional(readOnly = true)
    public OrganizationConfig.FlowPolicies getFlowPolicies(Long orgId) {
        if (orgId == null) {
            return OrganizationConfig.FlowPolicies.defaults();
        }
        return configRepository.findByOrganizationId(orgId)
                .map(OrganizationConfig::getFlowPolicies)
                .orElseGet(OrganizationConfig.FlowPolicies::defaults);
    }

    private OrganizationConfig getOrCreate(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
        return configRepository.findByOrganizationId(orgId)
                .orElseGet(() -> {
                    Organization org = organizationRepository.findById(orgId)
                            .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
                    OrganizationConfig created = OrganizationConfig.builder()
                            .organization(org)
                            .flowPreset("FULL_MANUFACTURING")
                            .allowOrgAdminCustomization(false)
                            .enabledModules(new LinkedHashSet<>(ALL_MODULES))
                            .flowPolicies(OrganizationConfig.FlowPolicies.defaults())
                            .flowGraph(defaultFlowGraph())
                            .workspaceSettings(OrganizationConfig.WorkspaceSettings.defaults())
                            .build();
                    return configRepository.save(created);
                });
    }

    private OrganizationConfig.WorkspaceSettings normalizeWorkspaceSettings(
            OrganizationConfig.WorkspaceSettings incoming) {
        String supplierPrefix = normalizeCodePrefix(incoming.getSupplierCodePrefix(), "SUP-");
        String warehousePrefix = normalizeCodePrefix(incoming.getWarehouseCodePrefix(), "WH-");
        Double gst = incoming.getDefaultGstPercent();
        if (gst != null && (gst < 0 || gst > 100)) {
            throw new IllegalArgumentException("defaultGstPercent must be between 0 and 100");
        }
        String gstin = incoming.getGstin() != null && !incoming.getGstin().isBlank()
                ? incoming.getGstin().trim().toUpperCase()
                : null;
        java.util.Map<String, OrganizationConfig.PdfTemplateConfig> pdfTemplates = new java.util.HashMap<>();
        if (incoming.getPdfTemplates() != null) {
            incoming.getPdfTemplates().forEach((key, tpl) -> {
                if (key == null || key.isBlank() || tpl == null) return;
                String cleanKey = key.trim().toUpperCase();
                String style = tpl.getStylePreset() != null ? tpl.getStylePreset().trim().toUpperCase() : "MERCURY";
                if (!style.equals("MERCURY") && !style.equals("COMPACT") && !style.equals("CLASSIC")) {
                    style = "MERCURY";
                }
                String pageSize = tpl.getPageSize() != null && tpl.getPageSize().trim().equalsIgnoreCase("LETTER")
                        ? "LETTER" : "A4";
                String density = tpl.getDensity() != null && tpl.getDensity().trim().equalsIgnoreCase("COMPACT")
                        ? "COMPACT" : "COMFORTABLE";
                String accent = tpl.getAccentColor() != null && tpl.getAccentColor().trim().matches("^#[0-9a-fA-F]{6}$")
                        ? tpl.getAccentColor().trim() : "#5266eb";
                pdfTemplates.put(cleanKey, OrganizationConfig.PdfTemplateConfig.builder()
                        .stylePreset(style)
                        .accentColor(accent)
                        .pageSize(pageSize)
                        .density(density)
                        .customTitle(tpl.getCustomTitle() != null && !tpl.getCustomTitle().isBlank()
                                ? tpl.getCustomTitle().trim() : null)
                        .footerNote(tpl.getFooterNote() != null && !tpl.getFooterNote().isBlank()
                                ? tpl.getFooterNote().trim() : null)
                        .showStatus(tpl.isShowStatus())
                        .showOrgMeta(tpl.isShowOrgMeta())
                        .showHeroCallout(tpl.isShowHeroCallout())
                        .showNotes(tpl.isShowNotes())
                        .showSignatures(tpl.isShowSignatures())
                        .build());
            });
        }
        return OrganizationConfig.WorkspaceSettings.builder()
                .supplierCodePrefix(supplierPrefix)
                .warehouseCodePrefix(warehousePrefix)
                .taxEnabled(incoming.isTaxEnabled())
                .gstin(gstin)
                .defaultGstPercent(gst)
                .pdfTemplates(pdfTemplates)
                .build();
    }

    private String normalizeCodePrefix(String raw, String fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String cleaned = raw.trim().toUpperCase().replaceAll("[^A-Z0-9\\-]", "");
        if (cleaned.isBlank()) {
            return fallback;
        }
        return cleaned.endsWith("-") ? cleaned : cleaned + "-";
    }

    private void applyPresetDefaults(OrganizationConfig config, String preset) {
        switch (preset) {
            case "AGRI_DISTRIBUTOR" -> {
                config.setEnabledModules(new LinkedHashSet<>(List.of(
                        "DASHBOARD", "MASTER_DATA", "CRM", "PROCUREMENT",
                        "INVENTORY", "SALES", "DISPATCH", "FINANCE", "REPORTS"
                )));
                config.setFlowPolicies(OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(false)
                        .finishedGoodsQcRequired(false)
                        .dispatchRequired(true)
                        .creditCheckMode("BLOCK")
                        .lotTracking("OPTIONAL")
                        .build());
            }
            case "RETAIL_GROCERY" -> {
                config.setEnabledModules(new LinkedHashSet<>(List.of(
                        "DASHBOARD", "MASTER_DATA", "PROCUREMENT",
                        "INVENTORY", "SALES", "FINANCE", "REPORTS"
                )));
                config.setFlowPolicies(OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(false)
                        .finishedGoodsQcRequired(false)
                        .dispatchRequired(false)
                        .creditCheckMode("WARN")
                        .lotTracking("OPTIONAL")
                        .build());
            }
            default -> {
                config.setEnabledModules(new LinkedHashSet<>(ALL_MODULES));
                config.setFlowPolicies(OrganizationConfig.FlowPolicies.defaults());
            }
        }
        if (config.getFlowGraph() == null || config.getFlowGraph().isEmpty()) {
            config.setFlowGraph(defaultFlowGraph());
        }
    }

    private Set<String> normalizeModules(Set<String> requested) {
        Set<String> next = new LinkedHashSet<>(CORE_MODULES);
        for (String mod : requested) {
            if (mod == null) continue;
            String upper = mod.trim().toUpperCase();
            if (ALL_MODULES.contains(upper)) {
                next.add(upper);
            }
        }
        // Keep hard domain dependencies valid
        if (next.contains("MANUFACTURING")) {
            next.add("INVENTORY");
        }
        if (next.contains("DISPATCH")) {
            next.add("INVENTORY");
            next.add("SALES");
        }
        if (next.contains("QUALITY")) {
            next.add("INVENTORY");
        }
        return next;
    }

    private Map<String, Object> defaultFlowGraph() {
        Map<String, Object> graph = new LinkedHashMap<>();
        graph.put("nodes", List.of(
                Map.of("id", "CRM", "label", "Leads & CRM", "lane", 0, "order", 0),
                Map.of("id", "PROCUREMENT", "label", "Procurement", "lane", 1, "order", 0),
                Map.of("id", "QUALITY", "label", "Quality (QC)", "lane", 1, "order", 1),
                Map.of("id", "INVENTORY", "label", "Inventory", "lane", 1, "order", 2),
                Map.of("id", "MANUFACTURING", "label", "Manufacturing", "lane", 1, "order", 3),
                Map.of("id", "MAINTENANCE", "label", "Maintenance", "lane", 2, "order", 0),
                Map.of("id", "SALES", "label", "Sales", "lane", 0, "order", 1),
                Map.of("id", "DISPATCH", "label", "Dispatch", "lane", 0, "order", 2),
                Map.of("id", "FINANCE", "label", "Finance & Credit", "lane", 0, "order", 3)
        ));
        return graph;
    }

    private OrganizationConfigResponse mapToResponse(OrganizationConfig c) {
        OrganizationConfig.WorkspaceSettings settings = c.getWorkspaceSettings() != null
                ? c.getWorkspaceSettings()
                : OrganizationConfig.WorkspaceSettings.defaults();
        return new OrganizationConfigResponse(
                c.getOrganization().getId(),
                c.getOrganization().getName(),
                c.getFlowPreset(),
                c.isAllowOrgAdminCustomization(),
                c.getEnabledModules(),
                c.getFlowPolicies(),
                c.getFlowGraph(),
                settings
        );
    }
}
