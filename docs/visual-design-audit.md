# Visual Design Audit — Plan M vs Mercury (Mobbin)

**Agent:** Visual Design Agent  
**Bar:** ≥95% visual fidelity where Mercury patterns apply  
**Rule:** Existing Plan M features only — never invent product modes (no Banking/Books). Design Gallery is not customer nav.

## Cycle

Retrieve Mobbin → Observe decisions → Compare → Implement → Screenshot → Validate → Refine  
**Screen order:** Home → Tasks → Reports → list screens…

Evidence: `docs/visual-evidence/`

---

## Corrections (this pass)

| Mistake | Fix |
| --- | --- |
| Invented **Ops \| Books** product switch | Removed — restored full existing module nav |
| **Design system** in customer sidebar | Removed — route remains `#/design-system` for local/dev only |
| **Move money** chrome copy | Reverted to **Quick create** (opens existing command palette) |

---

## Home pass — Mobbin references observed

| Screen | Link |
| --- | --- |
| Home 2×2 | https://mobbin.com/screens/a0539f69-cca9-4645-8f3d-aa59048efdd1 |
| Home welcome + cards | https://mobbin.com/screens/4f659ef8-b166-4ec3-a414-c7e43c30a50e |
| Home variants | https://mobbin.com/screens/607720b2-bd1f-4d7f-90e0-aa31e341fd92 |

Local refs: `docs/visual-evidence/home-pass/mercury-*.jpg`

### Mercury design decisions (Home — from images)

1. **First viewport:** `Welcome, {Name}` → pill CTAs (1 solid primary, rest soft gray) → **2×2 white cards** on light canvas.
2. **Hero card:** Small title, **very large** tabular amount, period label, green/red deltas, soft area chart + month ticks.
3. **List card:** Title + rows with circular mark, name left, value right; hairline row dividers; generous row padding.
4. **Metric cards:** Title → 3-column label/value (use `—` when empty) → footer “Inbox/Open …” + blue `View >`.
5. **Cards:** ~14px radius, hairline border, ~20–24px padding, almost no shadow.
6. **Do not copy** Mercury Banking/Books into Plan M — that is their product IA, not ours.

### Plan M mapping (data only)

| Mercury pattern | Plan M content |
| --- | --- |
| Balance hero | Sales invoiced + trend + MoM deltas |
| Accounts list | Pulse KPIs (production, shortages, QC, …) |
| Bill Pay | Operations: shortages / overdue POs / pending QC |
| Invoicing | Receivables: overdue / outstanding / late dispatch |
| Send / Transfer pills | Existing New PO / Sales order / Production order |

### Evidence

| File | Notes |
| --- | --- |
| `home-pass/plaan-home.png` | After correction + Home rebuild |
| `home-pass/mercury-a0539f69.jpg` | Primary Mobbin ref |

### Home pass 2 — secondary stack (Production / Equipment)

Ref: [Money movement home](https://mobbin.com/screens/165fa92f-e286-4c9c-8215-94d43b883300)

| Before | After (visual only) |
| --- | --- |
| Dense 2×2 colored `StatusCount` tiles for production | Mercury **Money movement** pair: Active / Completed `MovementCard`s + View all |
| Equipment bar + 3 mini tiles | Same pattern: Operational / Needs attention |
| ERP “Get started” panel chrome | Transactions-style list card |

Evidence: `home-pass/plaan-home.png`, `home-pass/plaan-home-production.png`

### Verdict — Home

`fail` vs ≥95%. Closer language on Production/Equipment; still not “this is Mercury” yet (hero polish, secondary CTA weight, chart fidelity, overall density/type).

**Constraint locked:** no business logic / feature invention — visual + layout only.

---

## Design Engineer gate — Home (independent)

**Agent:** Design Engineer (see `.cursor/skills/design-engineer-agent/SKILL.md`)  
**Evidence:** `docs/visual-evidence/home-pass/plaan-home.png`  
**Mobbin:** [a0539f69](https://mobbin.com/screens/a0539f69-cca9-4645-8f3d-aa59048efdd1) · [219afb2b](https://mobbin.com/screens/219afb2b-5131-4190-be99-3178913e29b9) · [7fec2a74](https://mobbin.com/screens/7fec2a74-4e68-4f3a-ae6e-91ed9d4279d2)  
**Full write-up:** `docs/design-engineer-review-home.md`

| Pass | Score | Verdict |
| --- | --- | --- |
| Pre-rebuild (user shot) | 22/50 (44%) | reject |
| **Rebuild (this cycle)** | **36/50 (72%)** | **revise** |

### Rebuild changes (`DashboardPage.tsx`)

- Calm first viewport: Welcome + pills + 2×2 only as primary composition
- Removed **Revenue vs purchases** BI chart from Home
- Pulse: soft geometric marks (no letter chips); `—` empties
- Plant movement: Mercury empty-sentence cards (not giant zeros)
- Attention / Get started only when needed; no Collections stack

### Home craft pass — Sales + Pulse (Mobbin 5873981a / a0539f69 + user Mercury balance refs)

| Change | Detail |
| --- | --- |
| Pulse icons | Factory / PackageX / Wrench / ClipboardCheck (etc.) — no random blobs |
| Sales invoiced | Mercury balance craft: **Catmull-Rom curves**, Last 30 days filter UI (client slice), green/red chips, graph⇄table breakdown + footer |

Evidence: `plaan-home.png`, `plaan-home-sales-curve.png`, `plaan-home-sales-table.png`, `plaan-home-sales-stable-hover.png`  
Filter is UI-only until backend period API.

### Design Engineer — hover shuffle fix

**Cause:** hero amount + month label mutated on scrub → card reflow.  
**Fix (Mobbin dbbf7fd1):** fixed `h-[320px]` card; hero never changes on hover; tooltip/crosshair are opacity overlays inside fixed plot; continuous nearest-point scrub.

Still **not** pass (≥90). Remaining: shell density, shorter Get started, deeper hero polish.

**Next:** Close Design Engineer gaps on Home until ≥90, then Tasks / Reports.

---

## Tasks pass — Approvals restyle (data preserved)

**Correction (user):** Boxed Bill Pay KPI cards were wrong vs the Transactions reference they shared. Switched to **open metric row**.

### Mobbin / user references

| Screen | Link |
| --- | --- |
| Transactions open metrics + table (primary) | https://mobbin.com/screens/aabcc897-2919-4f69-8bc7-c7455e4b04eb |
| Transactions ledger | https://mobbin.com/screens/868560a8-9acb-41d7-9708-82730b1257ad |
| User-provided Mercury Transactions | `assets/image-57bdd39c…` |
| User-provided Plan M (before fix) | `assets/image-11bcaf1e…` |

### Mercury design decisions (Transactions)

1. **No boxed KPIs** — muted label above large value, open row (`SummaryStrip` default).
2. **Stack:** Title → open metrics → tabs → soft white table.
3. **Rows:** Entity mark + primary/secondary text; quiet status pills (title case, no dots); step as text not badge soup.
4. Keep Plan M data: Actionable / Pending / Approved / Rejected · My Inbox / All Requests · Approve/Reject.

### Changes

| File | Change |
| --- | --- |
| `ApprovalsPage.tsx` | Open metrics; quieter table (EntityMark, single step text, soft badges) |
| `SummaryStrip.tsx` | Default = Transactions label→value open strip |

### Evidence

| File | Notes |
| --- | --- |
| `tasks-pass/plaan-tasks.png` | After open-metrics fix |
| `tasks-pass/mercury-transactions-aabcc897.jpg` | Transactions ref |

### Design Engineer — Tasks

**Write-up:** `docs/design-engineer-review-tasks.md` (prior Bill Pay score obsolete)  
**Verdict:** still **revise** — closer to Transactions KPIs; need filled-row shot + denser Mercury filter/table craft before ≥90.

---

## Reports pass — label-outside inputs + shell

**Lessons carried from Tasks (do not repeat):** match the cited Mercury pattern exactly; don’t strip data; don’t overcorrect borders; screenshots required.

### Mobbin references

| Screen | Link |
| --- | --- |
| Form labels outside inputs | https://mobbin.com/screens/b201dd4d-6c7c-488d-ba01-ea066b275aad |
| Complete profile fields | https://mobbin.com/screens/af33850e-9440-4851-932e-3c39e467a1af |
| Confirm contact / address fields | https://mobbin.com/screens/561ea683-6d0c-40b7-ba52-98fba100df81 |

### Changes

| File | Change |
| --- | --- |
| `Input.tsx` / `Select.tsx` / `DateField.tsx` / `NativeSelect.tsx` | Labels **outside above** the control; hairline 8px inputs |
| `fieldStyles.ts` | Shared `fieldLabel` + control tokens |
| `ReportPageLayout.tsx` | PageHeader + Report switcher with outside label + open metrics |
| Report filters | Wider field gaps; section labels match Mercury caption |

### Evidence

| File | Notes |
| --- | --- |
| `reports-pass/plaan-reports.png` | Customer Outstanding after pass |
| `reports-pass/mercury-form-*.jpg` | Label-outside refs |

### Verdict (labels)

`revise` — inputs match Mercury label-outside language.

---

## Reports pass 2 — bare tables (Cards Manage)

**User catch:** Pending Dispatches still had the rounded table box — same Cards mistake as Tasks. Audited **every** report.

### Mobbin reference

| Screen | Link |
| --- | --- |
| Cards Manage bare list | https://mobbin.com/screens/1d9bb27a-d400-42b5-b217-f76c91e1b12d |

### Mercury decision (locked)

Ledger / report tables **float on canvas** — hairline header + row dividers only. **No** `rounded-*` + `border` outer shell. Opt into a shell only with `bare={false}` (rare).

### Changes

| File | Change |
| --- | --- |
| `Table.tsx` | **`bare` defaults to `true`** so forgetting props cannot recreate the rounded box |
| All `*Report.tsx` data tables | `variant="list" bare` (explicit); chart/breakdown sections open (`space-y-4 py-1` / `divide-y`); MaterialConsumption sections `border-b` only |
| `ComingSoonReport.tsx` | Empty state no longer a rounded card shell |
| `ReportPageLayout.tsx` | Children not wrapped in a card |

### Component audit (every available report)

| Report | Labels outside | Underline tabs | Bare table | Open KPIs / charts |
| --- | --- | --- | --- | --- |
| Pending Dispatches | ✓ | ✓ Delivery Status | ✓ CDP border 0 / radius 0 | ✓ |
| Pending Purchase Orders | ✓ | — | ✓ | ✓ |
| Stock Summary | ✓ | — | ✓ | ✓ |
| Stock Movements | ✓ | — | ✓ | ✓ |
| Customer Outstanding | ✓ | ✓ | ✓ (+ invoice detail) | ✓ open bars |
| Supplier Outstanding | ✓ | ✓ | ✓ | ✓ |
| Purchase Summary | ✓ | — | ✓ | ✓ |
| Production Summary | ✓ | — | ✓ | ✓ |
| Material Consumption | ✓ | — | ✓ per group | ✓ |
| Rejection | ✓ | — | ✓ | ✓ remarks divide-y |
| Inspection Summary | ✓ | — | ✓ | ✓ |
| Expense | ✓ | — | ✓ | ✓ |
| Equipment Downtime | ✓ | — | ✓ | ✓ |
| Maintenance History | ✓ | — | ✓ | ✓ |
| Due/Overdue Maintenance | ✓ | — | ✓ | ✓ |

### Evidence

| File | Notes |
| --- | --- |
| `reports-pass/pending-dispatches-bare-table.png` | After shell purge — no rounded box |
| `reports-pass/stock-summary-bare-table.png` | Same |
| `reports-pass/pending-po-bare-table.png` | Same |
| Mobbin Cards Manage | https://mobbin.com/screens/1d9bb27a-d400-42b5-b217-f76c91e1b12d |

### Design Engineer — Reports tables

**Mobbin:** [Cards Manage](https://mobbin.com/screens/1d9bb27a-d400-42b5-b217-f76c91e1b12d)  
**Plan M:** `reports-pass/pending-dispatches-bare-table.png`

| Dimension | /5 | Note |
| --- | --- | --- |
| First viewport | 4 | Title → open KPIs → tabs → filters → bare table |
| Typography | 4 | Title/metrics match Tasks language |
| Card craft | n/a | Intentionally no table card |
| KPI language | 4 | Open strip |
| List / table rows | 4 | Bare; empty state only — need filled rows for final craft |
| Chart craft | 3 | Open bar stacks, not boxed |
| Button language | 4 | Export secondary + Report select |
| Shell quietness | 4 | Matches shell |
| Density / whitespace | 4 | Filter grid breathing room |
| Overall feel | 4 | Table shell mistake fixed; still not “this is Mercury” on filled data |

**Total: 39/50 (78%) — revise**

### Must-fix before ≥95 claim

- Filled-row screenshot (real pending lines) vs Cards row density
- Optional: denser header tracking / row padding tune once data shows

### Allowed to keep

- Bare table (no rounded outer box) — matches Cards
- Label-outside filters
- Underline Delivery Status tabs
- Open KPI strip

### Verdict

`revise` — rounded table box **gone** across reports; kit default locked. **Not pass** until filled-row craft scored.
