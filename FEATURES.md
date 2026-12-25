# Mandren — Industry Personas, Gaps & Flexible Feature Roadmap

**Audience:** Product, design, engineering  
**Source of truth for UI:** [`mercury.design.md`](mercury.design.md) + `.cursor/rules/design-system.mdc`  
**Source of truth for modules/presets:** `OrganizationConfigServiceImpl`, Flow Studio, `moduleAccess.ts`

This document interviews representative operators across industries Mandren targets, maps what they need vs what we ship today, and defines **customizable** capabilities so one product stays flexible without forking per customer. Every new feature must pass the **Design gate** at the end.

---

## 1. How Mandren stays flexible today

| Lever | What it does | Limit today |
|-------|----------------|-------------|
| **Module bundles / presets** | `FULL_MANUFACTURING`, `AGRI_DISTRIBUTOR`, `RETAIL_GROCERY` turn modules + flow policies on/off | Only 3 presets; no industry packs beyond modules |
| **Flow policies** | Incoming/FG QC required, dispatch required, credit WARN/BLOCK/NONE | No expiry, batch, tax, multi-warehouse routing policies |
| **Custom fields** | ITEM, CUSTOMER, LEAD, PO, SO | Not on GRN, invoice, equipment, dispatch, BOM |
| **Custom metrics** | COUNT/SUM/AVG on a few entities → dashboard | No industry KPI packs |
| **Approval rules** | Multi-step by role/user on PO, SO, Item, Expense, GRN, Lead | Not on payments, stock adjustments, production close |
| **Org roles + allowed modules** | Per-user module ACL | Fine for RBAC; not industry workflow packs |
| **Dashboard composition** | Pulse/setup/side panel follow `enabledModules` | Still generic copy; no industry “day one” playbooks |

**Principle:** Prefer **config + custom fields + policies + presets** over hard-coded industry apps. Only promote a need to a first-class module/entity when ≥2 industries need the same structured workflow.

---

## 2. Persona interviews (what they asked)

Each persona answers: *“Does Mandren cover what I need to run my business day-to-day?”*

Legend: **Have** = usable now · **Partial** = exists but thin / wrong shape · **Gap** = missing

---

### P1 — Grocery retailer / mini-mart owner  
**Preset fit:** `RETAIL_GROCERY`  
**Job:** Buy stock, sell over counter / WhatsApp orders, know what’s expiring, pay suppliers, collect from regulars.

| Need | Verdict | Notes |
|------|---------|--------|
| Items, suppliers, warehouses, customers | **Have** | Master data |
| Purchase orders + GRN | **Have** | Procurement |
| Stock levels, adjustments, transfers | **Have** | Inventory |
| Sales orders + invoices + receipts | **Have** | Sales + Finance |
| Fast “counter sale” / POS | **Partial** | Quick sale + barcode-first SO; not a full POS till |
| Batch / expiry / FEFO | **Have** | Lot ledger + GRN/opening/PR + FEFO attention |
| Multi-MRP / pack sizes (loose vs pack) | **Partial** | Item alternate UOM + conversion; docs still order in base UOM |
| GST / tax invoices (India) | **Have** | Header GST% + GSTIN; HSN; CGST/SGST vs IGST from org vs party GSTIN state |
| Low-stock & near-expiry alerts | **Partial** | Near-expiry attention; low-stock still thin |
| Simple retail dashboard | **Partial** | Module-aware KPIs help; no “today’s sales / dead stock” |

**Quote:** *“I don’t need BOM or machines. I need to know milk that expires tomorrow and a bill in 10 seconds.”*

---

### P2 — Agri / pesticide / fertilizer distributor  
**Preset fit:** `AGRI_DISTRIBUTOR`  
**Job:** Buy from manufacturers, sell to dealers/farmers, control credit, dispatch truckloads, track regulated products.

| Need | Verdict | Notes |
|------|---------|--------|
| CRM → sales pipeline | **Have** | Leads + convert |
| Credit block on SO | **Have** | `creditCheckMode: BLOCK` |
| Dispatch from SO | **Have** | Dispatch required policy |
| Batch / lot / manufacturing date / expiry | **Have** | Lot tracking policy + docs |
| Product registration / license fields | **Partial** | Custom fields on Item can hold this |
| Dealer hierarchy / routes | **Have** | Parent customer + territory |
| Schemes / season advances | **Gap** | Deferred (T2-3) |
| Returns from dealers | **Done** | Credit note lines + optional warehouse restock (`SALES_RETURN`) |
| Statutory reports (stock by batch) | **Gap** | Stock reports APIs incomplete in UI |

**Quote:** *“If I can’t show batch + expiry on every bag, the inspector shuts me down.”*

---

### P3 — Discrete manufacturer (furniture / metal fab / packaging)  
**Preset fit:** `FULL_MANUFACTURING`  
**Job:** Buy raw, BOM, issue to floor, produce, QC, ship, invoice.

| Need | Verdict | Notes |
|------|---------|--------|
| BOM + production orders + issues/receipts | **Have** | Manufacturing |
| Incoming / FG QC | **Have** | Quality + policies |
| Equipment + preventive WO | **Have** | Maintenance |
| Material shortage on release | **Have** | Production readiness |
| Multi-level BOM / phantom | **Have** | Nested active BOMs explode to leaf materials |
| Shop-floor time / labor booking | **Partial** | Routing + work centers; complete ops on MO (no time tickets yet) |
| Scrap & by-product | **Partial** | QC rejection exists; weak scrap costing |
| Job costing (material + labor) | **Gap** | Cost not first-class |
| Subcontracting (send out / receive) | **Have** | Manufacturing → Subcontract jobs |

**Quote:** *“BOMs and QC are why we bought this—but I still track subcontract plating in Excel.”*

---

### P4 — Process / batch manufacturer (food processing, chemicals, paints)  
**Preset fit:** Full ops + heavy Quality  
**Job:** Recipe/batch, yield, lot traceability, COA, shelf life.

| Need | Verdict | Notes |
|------|---------|--------|
| Production + QC templates | **Have** | |
| Recipe / formula with yield % | **Partial** | BOM expected yield % + MO expected/actual yield |
| Lot genealogy (which lots → which FG lot) | **Gap** | Lots exist; no lot-in → lot-out graph yet |
| COA / certificate of analysis | **Partial** | Inspection complete ≠ printable COA |
| Allergen / composition on item | **Partial** | Custom fields |
| Catch-weight / variable yield | **Gap** | |

**Quote:** *“Without lot in → lot out, I can’t do a recall in under a day.”*

---

### P5 — Textile / garment manufacturer  
**Preset fit:** Full manufacturing + strong inventory  
**Job:** Fabric rolls, shade/lot, cutting, multi-size SKUs, jobbers.

| Need | Verdict | Notes |
|------|---------|--------|
| Multi-attribute SKU (size × color) | **Have** | Parent item → attribute matrix → child SKUs |
| Roll / shade inventory | **Gap** | Needs lot + attributes |
| Cutting order / marker | **Gap** | |
| Job work / subcontract | **Have** | Same subcontract jobs as P3 |
| BOM (bill of materials for style) | **Partial** | Works if SKUs are exploded manually |

**Quote:** *“One ‘shirt’ isn’t one item—it’s 40 size-color combos and fabric lots.”*

---

### P6 — Building materials / cement / hardware distributor  
**Preset fit:** Agri-like commercial  
**Job:** High volume SKUs, truck dispatch, dealer credit, returns.

| Need | Verdict | Notes |
|------|---------|--------|
| Commercial buy–sell–dispatch–credit | **Have** | |
| Vehicle / trip / freight | **Have** | Vehicle + transporter + freight on dispatch |
| Sales returns | **Have** | Credit notes + optional restock |
| Price lists / dealer slabs | **Have** | Price lists + customer assign + SO lookup |
| Loading slips / e-way bill fields | **Partial** | Custom fields on SO/dispatch if extended |

---

### P7 — Pharma / nutraceutical (light)  
**Preset fit:** Full + QC  
**Job:** Batch, expiry, schedule H, QC release before sale.

| Need | Verdict | Notes |
|------|---------|--------|
| QC gates | **Have** | Policies |
| Batch / expiry / FEFO | **Gap** | Blocker |
| Quarantine → released stock | **Partial** | Pending QC in inventory; not full quarantine WH |
| Schedule / regulatory flags on item | **Partial** | Custom fields |

---

### P8 — Platform admin (Mandren operator)  
**Job:** Onboard orgs fast, reset access, tune modules without engineering.

| Need | Verdict | Notes |
|------|---------|--------|
| Create org + presets + admin user | **Have** | |
| Reset org user password | **Have** | Platform Organizations |
| Configure flows per tenant | **Have** | Flow Studio |
| Industry starter kits (fields, metrics, approvals) | **Have** | Platform Flow Studio → Apply industry pack |
| Audit log of admin actions | **Gap** | |

---

## 3. Cross-industry gap themes (prioritized)

Gaps clustered so we build **once**, customize **many**.

### Tier 0 — Fix current product gaps (ship quality)

These hurt every customer already using Mandren; do before new industry depth.

| ID | Gap | Status | Notes |
|----|-----|--------|-------|
| T0-1 | Report viewers for stock / movements / purchase & production summary / maintenance history & due | **Done** | Wired existing viewers into catalog + `ReportsPage` |
| T0-2 | Dashboard module-aware composition | **Done** | Pulse + side panel + setup from `enabledModules` |
| T0-3 | Approvals always visible | **Done** | Gated via `canUseApprovals` (PO/SO/Finance/CRM modules) |
| T0-4 | Hardcoded `SUP-` / `WH-` prefixes | **Done** | `workspaceSettings` prefixes in Settings |
| T0-5 | Thin Settings / tax stub | **Done** | GSTIN + default GST % foundation (line tax still Tier 1) |
| T0-6 | Design type floor in shared chrome | **Done** | Primitives + shell; residual page-local `text-[11px]` can clean as touched |

### Tier 1 — Foundation for regulated / perishable / process (unblocks P1, P2, P4, P7)

| ID | Feature | Customize via | First-class? |
|----|---------|---------------|--------------|
| T1-1 | **Lot / batch + expiry** on stock movements & docs | Policy: `lotTracking` NONE / OPTIONAL / REQUIRED | **Done** — ledger + GRN/opening/PR UI + stock overview by lot |
| T1-2 | **FEFO / expiry alerts** on dashboard + inventory | Module-aware attention (30-day horizon) | **Done** (depends on T1-1 data) |
| T1-3 | **Alternate UOM** (case ↔ piece) | Item master | **Done** (master data + list hint; line conversion UX later) |
| T1-4 | **Sales return / credit note** | Line credit notes + optional `SALES_RETURN` restock | **Done** |
| T1-5 | **Tax profile** | **Done** — GSTIN + default %; HSN; CGST/SGST vs IGST from GSTIN state codes |
| T1-6 | **Industry starter kits** | Platform Flow Studio apply pack (modules + fields + metrics; GST on retail/agri) | **Done** (approval templates / dashboard playbooks later) |

### Tier 2 — Commercial depth (P2, P6)

| ID | Feature | Customize via |
|----|---------|---------------|
| T2-1 | Price lists / customer-group pricing | **Done** — Master data tab + customer assign + SO auto-price |
| T2-2 | Dealer hierarchy / territory | **Done** — parent customer + territory on customer |
| T2-3 | Schemes (buy X get Y / seasonal) | **Deferred** — custom metrics + manual SO until demand |
| T2-4 | Vehicle / freight on dispatch | **Done** — vehicle/transporter existed; freight amount added |

### Tier 3 — Manufacturing depth (P3, P4, P5)

| ID | Feature | Customize via |
|----|---------|---------------|
| T3-1 | Subcontracting PO + receive against job | **Done** — SC jobs: issue materials / receive outputs (no lot/billing link yet) |
| T3-2 | Multi-level BOM | **Done** — nested ACTIVE BOMs explode on MO create/preview |
| T3-3 | Item variants (attributes) | **Done** — generate child SKUs from attribute axes on item |
| T3-4 | Routing / work centers / labor | **Done** — work centers, product routings, MO op snapshot + complete |
| T3-5 | Process yield / recipe | **Done** — BOM expected yield %; MO expected vs actual yield |

### Tier 4 — Retail speed (P1)

| ID | Feature | Customize via |
|----|---------|---------------|
| T4-1 | Counter / quick sale mode | **Done** — Quick sale CTA when retail / no-dispatch; barcode-first SO modal |
| T4-2 | Barcode scan on item / GRN / sale | **Done** — item barcode + master search + SO scan field (GRN stays PO-driven) |

---

## 4. Proposed industry packs (config, not forks)

Ship as **Platform → Apply industry pack** on an organization (extends presets).

| Pack | Modules (baseline) | Policies | Starter custom fields (examples) | Starter metrics |
|------|--------------------|----------|----------------------------------|-----------------|
| **Retail grocery** | Current `RETAIL_GROCERY` | credit WARN; no dispatch | Item: `shelfLifeDays`, `isPerishable`; Customer: `route` | Today’s sales invoiced, overdue AP |
| **Agri / pesticide** | Current `AGRI_DISTRIBUTOR` | credit BLOCK; dispatch on | Item: `registrationNo`, `toxicityClass`, `batchRequired=true`; Customer: `dealerType` | Overdue AR, overdue dispatches |
| **Discrete manufacturing** | Full | QC on; dispatch on | Item: `drawingNo`; Equipment: `criticality` | Active POs, shortages, FG pending QC |
| **Process / food** | Full + lot policy REQUIRED | QC on | Item: `allergen`, `yieldPct` | Rejection rate, overdue maint |
| **Building materials** | Agri-like | credit BLOCK | Customer: `creditDays`; Item: `bagSize` | Overdue AR, pending dispatches |

Packs must only use: modules, policies, custom fields, approval rule templates, custom metrics, setup-step copy. **No alternate UI skins.**

---

## 5. Customization contract (keep the app one product)

When adding a feature, choose the **lowest** layer that works:

1. **Copy / dashboard / setup steps** — module-aware composition only  
2. **Custom field + metric + approval template** — industry pack  
3. **Org / item policy flag** — e.g. lot required, tax enabled  
4. **First-class entity / workflow** — only if structured data + statuses + reports are shared across industries  

**Do not:** clone screens per industry, add rainbow status cells, or invent a second design language for “retail mode.”

---

## 6. Design gate (mandatory for every feature above)

From [`mercury.design.md`](mercury.design.md):

1. Tokens only — no raw hex / one-off radii; `rounded-md` (2px); `rounded-full` only avatars/logo  
2. Primitives only — `Button`, `Input`, `Select`, `DateField`, `Badge`, `Table`/`TH`/`TD`/`TR`, `UnderlineTabs`, `Modal`, stacked labels  
3. Status = `Badge` only  
4. Refs = `text-ref` / `RefLink`; Archivo + `tabular-nums`; no `text-[10px]` / `text-[11px]`  
5. List screens — max 4 ink KPIs; toolbar = search/filter; clickable rows → detail  
6. Tabs = `UnderlineTabs` (ink underline = label width)  
7. Default CTA = `Button variant="primary"` (ink)  
8. New modules appear in sidebar only via `enabledModules` + `TAB_TO_MODULE`  
9. Match visual density of Master Data / Create PO / Inventory tabs  

Any industry pack that needs a new screen must look like an existing Mandren list + modal, not a separate product.

---

## 7. Recommended build order (next 90 days)

```mermaid
flowchart TD
  t0[Tier0 product gaps]
  t1a[Lot batch expiry]
  t1b[Tax profile GST]
  t1c[Sales return]
  t1d[Industry packs]
  t2[Price lists and returns depth]
  t3[Subcontract and variants]
  t0 --> t1a
  t0 --> t1b
  t0 --> t1c
  t1a --> t1d
  t1b --> t1d
  t1c --> t2
  t1d --> t3
```

1. **Tier 0** — reports UI, settings series/tax stub, design floor, approval/module polish  
2. **T1-1 + T1-2** — lot/expiry (unblocks grocery, agri, pharma, process)  
3. **T1-5** — GST-ready invoices (India GTM)  
4. **T1-4** — sales returns  
5. **T1-6** — industry packs on platform create-org / Flow Studio  
6. Then Tier 2/3 by signed customer demand  

---

## 8. Persona scorecard (honest)

| Persona | Can run core ops today? | Blockers to “yes, confidently” |
|---------|-------------------------|--------------------------------|
| Grocery retailer | Yes | Expiry/FEFO polish; POS depth later |
| Pesticide distributor | Mostly | Batch/expiry, returns, schemes |
| Discrete manufacturer | Yes | Routing / labor; variants |
| Process manufacturer | Weak | Lots, yield, genealogy |
| Textile | Weak | Variants, rolls/shade |
| Building materials distributor | Mostly | Returns, price lists, freight |
| Pharma light | Weak | Lots + quarantine release |
| Platform admin | Yes | Industry packs, audit |

---

## 9. Decision log

| Decision | Choice |
|----------|--------|
| One app vs industry forks | **One app**; packs + policies |
| Lot tracking | **First-class** inventory (Tier 1) |
| GST | **First-class** tax on finance docs (Tier 1) |
| POS / counter sale | **Mode** on Sales for retail pack (Tier 4) |
| Schemes / dealer hierarchy | Config / fields first; promote later |
| Design | Always [`mercury.design.md`](mercury.design.md); no industry skins |

---

*Last updated: 2026-11-29 · Grounded in current codebase modules, presets, Flow Studio, and dashboard composition.*
