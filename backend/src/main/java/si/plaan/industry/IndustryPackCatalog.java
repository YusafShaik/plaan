package si.plaan.industry;

import si.plaan.dto.request.SaveCustomFieldRequest;
import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.entity.OrganizationConfig;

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
                        metric("Overdue AP", "FINANCE", "PURCHASE_ORDER", "COUNT", null, "status", "EQ", "POSTED", "number")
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
                        metric("Open purchase orders", "PROCUREMENT", "PURCHASE_ORDER", "COUNT", null, "status", "EQ", "APPROVED", "number"),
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
