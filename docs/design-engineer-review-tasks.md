## Design Engineer review — Tasks (Approvals)

**Mobbin:** [Bill Pay KPI + tabs](https://mobbin.com/screens/4ede51e2-e6cb-4301-9d67-3f3066efcef2) · [Bill Pay Inbox](https://mobbin.com/screens/d989795f-1f53-4ea4-9f9e-bf05ab5fa6ca) · [Invoicing KPIs](https://mobbin.com/screens/162a8dba-cf80-4206-9d53-4a4dba64740e) · [Tasks Incomplete pills](https://mobbin.com/screens/472a8163-7374-43eb-8661-51fe5c3223bd)  
**Plan M evidence:** `docs/visual-evidence/tasks-pass/plaan-tasks.png`

**Constraint:** Approvals data preserved (My Inbox / All Requests, Actionable / Pending / Approved / Rejected KPIs, approval table + actions). Mercury **Bill Pay** chrome mapped onto that data — not Mercury Tasks Incomplete/Completed shell (that pass removed KPIs and was reverted).

### Score

| Dimension | /5 | Note |
| --- | --- | --- |
| 1 First viewport composition | 4 | Title → KPI cards → underline tabs → table matches Bill Pay stack |
| 2 Typography hierarchy | 4 | ~28px title; large KPI numerals; muted labels; quiet table headers |
| 3 Card craft | 4 | Hairline, ~12px radius, white cards; gutters OK |
| 4 Metric / KPI language | 4 | Value-first Bill Pay order; tone colors on Approved/Rejected; 4 cards vs Mercury’s 3 is data |
| 5 List / table rows | 3 | Headers Mercury-quiet; empty state only — no live row craft to judge |
| 6 Chart craft | 5 | N/A on this screen |
| 7 Button language | 3 | Refresh secondary OK; Approve/Reject not visible in empty shot |
| 8 Shell quietness | 3 | Sidebar still denser than Mercury; Tasks active state fine |
| 9 Density / whitespace | 4 | Airy stack; empty table shell still a bit tall/heavy |
| 10 Overall product feel | 3 | Structure reads Mercury Bill Pay; still not “screenshot swap” |

**Total: 37/50 (74%) — revise**

### Top gaps (max 5)

1. Empty table shell + centered empty illustration still feel kit-default vs Mercury’s quieter empty lists.
2. No Status filter row under tabs (Mercury Bill Pay has it) — do not invent unless Product asks; visual gap only.
3. Shell density (sidebar modules) still pulls away from Mercury calm.
4. Tab counts are plain numbers; Mercury often uses slightly more badge-like weight.
5. Need a non-empty Approvals dataset shot to score row/status-pill/action craft.

### Must-fix before next claim of fidelity

- Capture Tasks with real approval rows (status pills, Approve/Reject) and re-score list craft.
- Soften empty-state chrome (less circular hero icon, tighter table height when empty).
- Optional: Mercury-style muted count chip on tabs if still reading flat.

### Allowed to keep

- My Inbox / All Requests (not Incomplete/Completed) — Plan M product IA
- Four KPI cards with Approvals metrics
- Approve / Reject decision flow and modal
- Bill Pay layout order: KPIs above underline tabs
