package si.plaan.industry;

import si.plaan.dto.request.SaveCustomFieldRequest;
import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.OrganizationConfig;
import si.plaan.entity.Role;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Static industry starter kits — modules/policies via flowPreset + seeded fields/metrics. */
public final class IndustryPackCatalog {

    private static final Map<String, IndustryPackDefinition> PACKS = new LinkedHashMap<>();

    static {
        PACKS.put("RETAIL_GROCERY", new IndustryPackDefinition(
                "RETAIL_GROCERY",
                "Retail grocery",
                "Procurement, inventory, sales & finance. Lot optional; credit warn; GST ready.",
                "RETAIL_GROCERY",
                null,
                OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .defaultGstPercent(18.0)
                        .build(),
                List.of(
                        field("ITEM", "shelfLifeDays", "Shelf life (days)", "NUMBER", 10),
                        field("ITEM", "isPerishable", "Perishable", "BOOLEAN", 20),
                        field("CUSTOMER", "route", "Delivery route", "TEXT", 10)
                ),
                List.of(
                        metric("Today's sales invoiced", "FINANCE", "SALES_INVOICE", "COUNT", null, null, null, null, "number"),
                        metric("Overdue AP", "FINANCE", "PURCHASE_INVOICE", "COUNT", null, "overdue", "EQ", "true", "number")
                )
        ));

        PACKS.put("AGRI_PESTICIDE", new IndustryPackDefinition(
                "AGRI_PESTICIDE",
                "Agri / pesticide",
                "Distributor stack with dispatch + credit block. Lot optional; GST ready.",
                "AGRI_DISTRIBUTOR",
                null,
                OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .defaultGstPercent(18.0)
                        .build(),
                List.of(
                        field("ITEM", "registrationNo", "Registration no.", "TEXT", 10),
                        field("ITEM", "toxicityClass", "Toxicity class", "SELECT", 20,
                                List.of("Green", "Blue", "Yellow", "Red")),
                        field("ITEM", "batchRequired", "Batch required", "BOOLEAN", 30),
                        field("CUSTOMER", "dealerType", "Dealer type", "SELECT", 10,
                                List.of("Distributor", "Retailer", "Institution"))
                ),
                List.of(
                        metric("Overdue AR", "FINANCE", "SALES_INVOICE", "COUNT", null, null, null, null, "number"),
                        metric("Open dispatches", "DISPATCH", "SALES_ORDER", "COUNT", null, "status", "EQ", "CONFIRMED", "number")
                )
        ));

        PACKS.put("DISCRETE_MANUFACTURING", new IndustryPackDefinition(
                "DISCRETE_MANUFACTURING",
                "Discrete manufacturing",
                "Full modules with QC & dispatch. Drawing number on items.",
                "FULL_MANUFACTURING",
                null,
                null,
                List.of(
                        field("ITEM", "drawingNo", "Drawing no.", "TEXT", 10)
                ),
                List.of(
                        metric("Open purchase orders", "PROCUREMENT", "PURCHASE_ORDER", "COUNT", null, "status", "EQ", "ISSUED", "number"),
                        metric("Active sales orders", "SALES", "SALES_ORDER", "COUNT", null, "status", "EQ", "CONFIRMED", "number")
                )
        ));

        PACKS.put("PROCESS_FOOD", new IndustryPackDefinition(
                "PROCESS_FOOD",
                "Process / food",
                "Full manufacturing with lot tracking required. Allergen & yield on items.",
                "FULL_MANUFACTURING",
                OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(true)
                        .finishedGoodsQcRequired(true)
                        .dispatchRequired(true)
                        .creditCheckMode("WARN")
                        .lotTracking("REQUIRED")
                        .build(),
                null,
                List.of(
                        field("ITEM", "allergen", "Allergen", "TEXT", 10),
                        field("ITEM", "yieldPct", "Yield %", "NUMBER", 20)
                ),
                List.of(
                        metric("Posted sales invoices", "FINANCE", "SALES_INVOICE", "COUNT", null, "status", "EQ", "POSTED", "number")
                )
        ));

        PACKS.put("BUILDING_MATERIALS", new IndustryPackDefinition(
                "BUILDING_MATERIALS",
                "Building materials",
                "Agri-like distributor modules; credit block. Bag size & credit days.",
                "AGRI_DISTRIBUTOR",
                null,
                null,
                List.of(
                        field("ITEM", "bagSize", "Bag size", "TEXT", 10),
                        field("CUSTOMER", "creditDays", "Credit days", "NUMBER", 10)
                ),
                List.of(
                        metric("Overdue AR", "FINANCE", "SALES_INVOICE", "COUNT", null, null, null, null, "number"),
                        metric("Pending dispatches", "DISPATCH", "SALES_ORDER", "COUNT", null, "status", "EQ", "CONFIRMED", "number")
                )
        ));

        PACKS.put("ENGINEERING_ETO", new IndustryPackDefinition(
                "ENGINEERING_ETO",
                "Engineering ETO",
                "Engineer-to-Order equipment builders. Strict IQC/FGI, required lot traceability, engineering drawing metadata & MTO gates.",
                "FULL_MANUFACTURING",
                OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(true)
                        .finishedGoodsQcRequired(true)
                        .dispatchRequired(true)
                        .creditCheckMode("BLOCK")
                        .lotTracking("REQUIRED")
                        .build(),
                OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .defaultGstPercent(18.0)
                        .build(),
                List.of(
                        field("ITEM", "drawing_no", "Drawing number", "TEXT", 10),
                        field("ITEM", "drawing_revision", "Drawing revision", "TEXT", 20),
                        field("ITEM", "material_grade", "Material grade", "TEXT", 30),
                        field("ITEM", "heat_batch_no", "Heat / batch number", "TEXT", 40),
                        field("ITEM", "tolerance_spec", "Tolerance spec", "TEXT", 50),
                        field("SALES_ORDER", "project_reference", "Project / WBS reference", "TEXT", 10),
                        field("PURCHASE_ORDER", "test_cert_required", "Mill test certificate required", "BOOLEAN", 10)
                ),
                List.of(
                        metric("Active production orders", "MANUFACTURING", "PRODUCTION_ORDER", "COUNT", null, "status", "EQ", "IN_PROGRESS", "number"),
                        metric("Avg manufacturing yield %", "MANUFACTURING", "PRODUCTION_ORDER", "AVG", "actualYieldPercent", null, null, null, "number"),
                        metric("Total scrap qty", "MANUFACTURING", "PRODUCTION_ORDER", "SUM", "scrapQuantity", null, null, null, "number"),
                        metric("Confirmed MTO order book", "SALES", "SALES_ORDER", "SUM", "totalAmount", "status", "EQ", "CONFIRMED", "currency"),
                        metric("Open supplier PO value", "PROCUREMENT", "PURCHASE_ORDER", "SUM", "totalAmount", "status", "EQ", "ISSUED", "currency")
                ),
                List.of(
                        "DASHBOARD", "MASTER_DATA", "CRM", "PROCUREMENT", "INVENTORY",
                        "MANUFACTURING", "QUALITY", "SALES", "DISPATCH", "FINANCE",
                        "MAINTENANCE", "REPORTS"
                ),
                List.of(
                        new IndustryPackDefinition.ApprovalRuleSeed(
                                ApprovalEntityType.PURCHASE_ORDER,
                                "High-Value Engineering PO Sign-Off",
                                "totalAmount", "GT", "50000",
                                Role.ROLE_ORG_ADMIN, "Engineering & Procurement Approval"),
                        new IndustryPackDefinition.ApprovalRuleSeed(
                                ApprovalEntityType.SALES_ORDER,
                                "MTO Contract Release Approval",
                                "totalAmount", "GT", "100000",
                                Role.ROLE_ORG_ADMIN, "Commercial & Engineering Release")
                )
        ));

        PACKS.put("PRECISION_JOB_SHOP", new IndustryPackDefinition(
                "PRECISION_JOB_SHOP",
                "Precision Job Shop",
                "CNC & precision contract shops. Drawing revision, GD&T tolerances, strict IQC/FGI, yield/scrap KPIs & tooling approvals.",
                "FULL_MANUFACTURING",
                OrganizationConfig.FlowPolicies.builder()
                        .incomingQcRequired(true)
                        .finishedGoodsQcRequired(true)
                        .dispatchRequired(true)
                        .creditCheckMode("WARN")
                        .lotTracking("REQUIRED")
                        .build(),
                OrganizationConfig.WorkspaceSettings.builder()
                        .taxEnabled(true)
                        .defaultGstPercent(18.0)
                        .build(),
                List.of(
                        field("ITEM", "drawing_no", "Drawing number", "TEXT", 10),
                        field("ITEM", "drawing_revision", "Revision", "TEXT", 20),
                        field("ITEM", "material_grade", "Alloy / material grade", "TEXT", 30),
                        field("ITEM", "heat_batch_no", "Heat / batch number", "TEXT", 40),
                        field("ITEM", "tolerance_spec", "Tolerance / GD&T spec", "TEXT", 50),
                        field("ITEM", "target_cycle_min", "Target cycle time (min)", "NUMBER", 60),
                        field("PURCHASE_ORDER", "subcontract_process", "Subcontract / finish op", "TEXT", 10)
                ),
                List.of(
                        metric("In-progress CNC jobs", "MANUFACTURING", "PRODUCTION_ORDER", "COUNT", null, "status", "EQ", "IN_PROGRESS", "number"),
                        metric("Shop floor yield %", "MANUFACTURING", "PRODUCTION_ORDER", "AVG", "actualYieldPercent", null, null, null, "number"),
                        metric("Cumulative scrap qty", "MANUFACTURING", "PRODUCTION_ORDER", "SUM", "scrapQuantity", null, null, null, "number"),
                        metric("Open subcontract & material POs", "PROCUREMENT", "PURCHASE_ORDER", "COUNT", null, "status", "EQ", "ISSUED", "number"),
                        metric("Open receivables balance", "FINANCE", "SALES_INVOICE", "SUM", "outstandingAmount", "status", "EQ", "POSTED", "currency")
                ),
                List.of(
                        "DASHBOARD", "MASTER_DATA", "PROCUREMENT", "INVENTORY",
                        "MANUFACTURING", "QUALITY", "SALES", "DISPATCH", "FINANCE",
                        "MAINTENANCE", "REPORTS"
                ),
                List.of(
                        new IndustryPackDefinition.ApprovalRuleSeed(
                                ApprovalEntityType.GOODS_RECEIPT,
                                "First-Article Material Receipt Gate",
                                null, "ALWAYS", null,
                                Role.ROLE_ORG_ADMIN, "Quality / Incoming Receipt Sign-Off"),
                        new IndustryPackDefinition.ApprovalRuleSeed(
                                ApprovalEntityType.PURCHASE_ORDER,
                                "Precision Tooling & Job-Work PO Gate",
                                "totalAmount", "GT", "25000",
                                Role.ROLE_ORG_ADMIN, "Plant Manager Approval")
                )
        ));
    }

    private IndustryPackCatalog() {}

    public static List<IndustryPackDefinition> all() {
        return List.copyOf(PACKS.values());
    }

    public static Optional<IndustryPackDefinition> find(String packId) {
        if (packId == null || packId.isBlank()) return Optional.empty();
        return Optional.ofNullable(PACKS.get(packId.trim().toUpperCase()));
    }

    private static SaveCustomFieldRequest field(
            String entity, String key, String label, String type, int order) {
        return field(entity, key, label, type, order, null);
    }

    private static SaveCustomFieldRequest field(
            String entity, String key, String label, String type, int order, List<String> options) {
        return new SaveCustomFieldRequest(
                entity, key, label, type, options, false, true, true, order);
    }

    private static SaveCustomMetricRequest metric(
            String name,
            String module,
            String entity,
            String aggregation,
            String targetField,
            String filterField,
            String filterOperator,
            String filterValue,
            String format) {
        return new SaveCustomMetricRequest(
                name, module, entity, aggregation, targetField,
                filterField, filterOperator, filterValue, format, true);
    }
}
