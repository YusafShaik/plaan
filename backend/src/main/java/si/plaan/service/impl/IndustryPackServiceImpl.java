package si.plaan.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import si.plaan.dto.request.SaveCustomFieldRequest;
import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.dto.request.UpdateOrganizationConfigRequest;
import si.plaan.dto.response.ApplyIndustryPackResponse;
import si.plaan.dto.response.IndustryPackSummaryResponse;
import si.plaan.dto.response.OrganizationConfigResponse;
import si.plaan.entity.ApprovalRule;
import si.plaan.entity.Organization;
import si.plaan.entity.OrganizationConfig;
import si.plaan.industry.IndustryPackCatalog;
import si.plaan.industry.IndustryPackDefinition;
import si.plaan.repository.ApprovalRuleRepository;
import si.plaan.repository.CustomFieldDefinitionRepository;
import si.plaan.repository.CustomMetricDefinitionRepository;
import si.plaan.repository.OrganizationRepository;
import si.plaan.service.CustomFieldService;
import si.plaan.service.CustomMetricService;
import si.plaan.service.IndustryPackService;
import si.plaan.service.OrganizationConfigService;

import java.util.ArrayList;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class IndustryPackServiceImpl implements IndustryPackService {

    private final OrganizationConfigService organizationConfigService;
    private final CustomFieldService customFieldService;
    private final CustomMetricService customMetricService;
    private final CustomFieldDefinitionRepository customFieldDefinitionRepository;
    private final CustomMetricDefinitionRepository customMetricDefinitionRepository;
    private final ApprovalRuleRepository approvalRuleRepository;
    private final OrganizationRepository organizationRepository;

    @Override
    @Transactional(readOnly = true)
    public List<IndustryPackSummaryResponse> listPacks() {
        List<IndustryPackSummaryResponse> out = new ArrayList<>();
        for (IndustryPackDefinition pack : IndustryPackCatalog.all()) {
            out.add(new IndustryPackSummaryResponse(
                    pack.id(),
                    pack.label(),
                    pack.description(),
                    pack.flowPreset(),
                    pack.fields().size(),
                    pack.metrics().size()
            ));
        }
        return out;
    }

    @Override
    @Transactional
    public ApplyIndustryPackResponse applyPack(Long orgId, String packId) {
        IndustryPackDefinition pack = IndustryPackCatalog.find(packId)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Unknown industry pack '" + packId + "'. Use GET /industry-packs for valid ids."));

        // Baseline modules + policies from flow preset
        OrganizationConfigResponse afterPreset = organizationConfigService.applyPreset(
                orgId, pack.flowPreset(), true);

        OrganizationConfig.WorkspaceSettings workspace = mergeWorkspace(
                afterPreset.workspaceSettings(), pack.workspaceOverrides());

        OrganizationConfigResponse config = afterPreset;
        if (pack.policyOverrides() != null
                || pack.workspaceOverrides() != null
                || (pack.recommendedModules() != null && !pack.recommendedModules().isEmpty())) {
            config = organizationConfigService.updateConfig(
                    orgId,
                    new UpdateOrganizationConfigRequest(
                            null,
                            true,
                            pack.recommendedModules() != null && !pack.recommendedModules().isEmpty()
                                    ? new java.util.LinkedHashSet<>(pack.recommendedModules())
                                    : null,
                            pack.policyOverrides(),
                            null,
                            pack.workspaceOverrides() != null ? workspace : null
                    ),
                    true
            );
        }

        int fieldsCreated = 0;
        int fieldsSkipped = 0;
        for (SaveCustomFieldRequest field : pack.fields()) {
            String entity = field.entityType().trim().toUpperCase();
            String key = field.fieldKey().trim();
            if (customFieldDefinitionRepository
                    .existsByOrganizationIdAndEntityTypeAndFieldKeyIgnoreCase(orgId, entity, key)) {
                fieldsSkipped++;
                continue;
            }
            customFieldService.createDefinition(orgId, field, true);
            fieldsCreated++;
        }

        int metricsCreated = 0;
        int metricsSkipped = 0;
        for (SaveCustomMetricRequest metric : pack.metrics()) {
            if (customMetricDefinitionRepository
                    .existsByOrganizationIdAndNameIgnoreCase(orgId, metric.name().trim())) {
                metricsSkipped++;
                continue;
            }
            customMetricService.createDefinition(orgId, metric, true);
            metricsCreated++;
        }

        if (pack.approvalRules() != null && !pack.approvalRules().isEmpty()) {
            Organization org = organizationRepository.findById(orgId).orElse(null);
            if (org != null) {
                List<ApprovalRule> existingRules = approvalRuleRepository
                        .findByOrganizationIdOrderByEntityTypeAscPriorityAscIdAsc(orgId);
                for (IndustryPackDefinition.ApprovalRuleSeed seed : pack.approvalRules()) {
                    boolean dup = existingRules.stream().anyMatch(r ->
                            r.getEntityType() == seed.entityType() && r.getName().equalsIgnoreCase(seed.name()));
                    if (dup) continue;
                    approvalRuleRepository.save(ApprovalRule.builder()
                            .organization(org)
                            .entityType(seed.entityType())
                            .name(seed.name())
                            .conditionField(seed.conditionField())
                            .conditionOperator(seed.conditionOperator())
                            .conditionValue(seed.conditionValue())
                            .active(true)
                            .priority(10)
                            .steps(List.of(ApprovalRule.StepDefinition.builder()
                                    .stepOrder(1)
                                    .stepName(seed.stepName())
                                    .approverType("ROLE")
                                    .approverRole(seed.approverRole())
                                    .build()))
                            .build());
                }
            }
        }

        log.info("Applied industry pack {} to org {}: fields +{}/skip {}, metrics +{}/skip {}",
                pack.id(), orgId, fieldsCreated, fieldsSkipped, metricsCreated, metricsSkipped);

        return new ApplyIndustryPackResponse(
                pack.id(),
                pack.label(),
                pack.flowPreset(),
                fieldsCreated,
                fieldsSkipped,
                metricsCreated,
                metricsSkipped,
                config
        );
    }

    private OrganizationConfig.WorkspaceSettings mergeWorkspace(
            OrganizationConfig.WorkspaceSettings current,
            OrganizationConfig.WorkspaceSettings overrides) {
        OrganizationConfig.WorkspaceSettings base = current != null
                ? current
                : OrganizationConfig.WorkspaceSettings.defaults();
        if (overrides == null) {
            return base;
        }
        return OrganizationConfig.WorkspaceSettings.builder()
                .supplierCodePrefix(overrides.getSupplierCodePrefix() != null
                        ? overrides.getSupplierCodePrefix() : base.getSupplierCodePrefix())
                .warehouseCodePrefix(overrides.getWarehouseCodePrefix() != null
                        ? overrides.getWarehouseCodePrefix() : base.getWarehouseCodePrefix())
                .taxEnabled(overrides.isTaxEnabled() || base.isTaxEnabled())
                .gstin(overrides.getGstin() != null ? overrides.getGstin() : base.getGstin())
                .defaultGstPercent(overrides.getDefaultGstPercent() != null
                        ? overrides.getDefaultGstPercent() : base.getDefaultGstPercent())
                .build();
    }
}
