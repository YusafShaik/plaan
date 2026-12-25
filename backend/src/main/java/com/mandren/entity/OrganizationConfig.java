package com.mandren.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
    name = "organization_configs",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_org_configs_org_id", columnNames = {"organization_id"})
    }
)
public class OrganizationConfig extends BaseEntity {

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "flow_preset", nullable = false, length = 40)
    @Builder.Default
    private String flowPreset = "FULL_MANUFACTURING";

    @Column(name = "allow_org_admin_customization", nullable = false)
    @Builder.Default
    private boolean allowOrgAdminCustomization = false;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "enabled_modules", nullable = false, columnDefinition = "jsonb")
    @Builder.Default
    private Set<String> enabledModules = new LinkedHashSet<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "flow_policies", nullable = false, columnDefinition = "jsonb")
    @Builder.Default
    private FlowPolicies flowPolicies = FlowPolicies.defaults();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "flow_graph", nullable = false, columnDefinition = "jsonb")
    @Builder.Default
    private Map<String, Object> flowGraph = new LinkedHashMap<>();

    /** Nullable so existing tenants can migrate; null treated as defaults in service layer. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "workspace_settings", columnDefinition = "jsonb")
    @Builder.Default
    private WorkspaceSettings workspaceSettings = WorkspaceSettings.defaults();

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class WorkspaceSettings {
        @Builder.Default
        private String supplierCodePrefix = "SUP-";

        @Builder.Default
        private String warehouseCodePrefix = "WH-";

        /** When true, finance docs may collect GST fields (Tier 1 tax rollout). */
        @Builder.Default
        private boolean taxEnabled = false;

        private String gstin;

        private Double defaultGstPercent;

        @Builder.Default
        private Map<String, PdfTemplateConfig> pdfTemplates = new HashMap<>();

        public static WorkspaceSettings defaults() {
            return WorkspaceSettings.builder().build();
        }
    }

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PdfTemplateConfig {
        @Builder.Default
        private String stylePreset = "MERCURY";

        @Builder.Default
        private String accentColor = "#5266eb";

        @Builder.Default
        private String pageSize = "A4";

        @Builder.Default
        private String density = "COMFORTABLE";

        private String customTitle;

        private String footerNote;

        @Builder.Default
        private boolean showStatus = true;

        @Builder.Default
        private boolean showOrgMeta = true;

        @Builder.Default
        private boolean showHeroCallout = true;

        @Builder.Default
        private boolean showNotes = true;

        @Builder.Default
        private boolean showSignatures = true;
    }

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FlowPolicies {
        @Builder.Default
        private boolean incomingQcRequired = true;

        @Builder.Default
        private boolean finishedGoodsQcRequired = true;

        @Builder.Default
        private boolean dispatchRequired = true;

        @Builder.Default
        private String creditCheckMode = "WARN";

        /** NONE = ignore lots; OPTIONAL = capture if provided; REQUIRED = inbound must have lot. */
        @Builder.Default
        private String lotTracking = "NONE";

        /** When true, SO confirm / MO release blocks if Available stock cannot cover full order quantity. */
        @Builder.Default
        private boolean strictStockReservation = false;

        /** When true, shop-floor MO operations must be started/completed sequentially (step N-1 before N). */
        @Builder.Default
        private boolean enforceOperationSequence = false;

        public static FlowPolicies defaults() {
            return FlowPolicies.builder().build();
        }
    }
}
