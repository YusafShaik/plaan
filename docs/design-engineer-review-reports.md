# Design Engineer review — Reports (bare tables)

**Mobbin:** [Cards Manage](https://mobbin.com/screens/1d9bb27a-d400-42b5-b217-f76c91e1b12d)  
**Plan M evidence:** `docs/visual-evidence/reports-pass/pending-dispatches-bare-table.png`  
**Also:** `stock-summary-bare-table.png`, `pending-po-bare-table.png`

### Score

| Dimension | /5 | Note |
| --- | --- | --- |
| First viewport composition | 4 | Title → open KPIs → tabs/filters → bare list |
| Typography hierarchy | 4 | Matches Tasks/Reports chrome |
| Card craft | n/a | Table must not be a card — verified |
| Metric / KPI language | 4 | Open label→value strip |
| List / table rows | 4 | Bare hairline header; empty state only in shot |
| Chart craft | 3 | Open breakdown bars |
| Button language | 4 | Secondary Export + labeled Report select |
| Shell quietness | 4 | Sidebar/top bar consistent |
| Density / whitespace | 4 | Filter grid OK |
| Overall product feel | 4 | Shell mistake fixed; filled data still needed |

**Total: 39/50 (78%) — revise**

### Top gaps

1. No filled data rows in evidence — cannot score Cards row padding/mark density to 5.
2. Chart/breakdown sections still slightly generic vs Mercury insight wells.
3. Search fields on Stock/Expense are unlabeled (placeholder-only) — acceptable for search, but inconsistent with labeled filters.

### Must-fix before next claim of fidelity

- Capture a report with real rows and re-score list craft.
- Do not reintroduce `rounded-* border` wrappers around ledger tables.

### Allowed to keep

- `Table` bare-by-default
- Label-outside Select/DateField filters
- UnderlineTabs on Delivery / due-status filters
- Open SummaryStrip KPIs
