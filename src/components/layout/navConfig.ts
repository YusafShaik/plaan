export interface SidebarSubItem {
  id: string
  label: string
  description: string
}

/**
 * Mercury-style secondary module views rendered as indented links
 * beneath the active parent item in the left sidebar.
 * Keeps horizontal tab bars off high-density pages (0–3 inline tabs max).
 */
export const SIDEBAR_SUB_ITEMS: Record<string, SidebarSubItem[]> = {
  procurement: [
    { id: 'orders', label: 'Purchase orders', description: 'Supplier orders, approvals, and fulfillment status.' },
    { id: 'requisitions', label: 'Requisitions & RFQs', description: 'Internal purchase requests, vendor quotes, and awards.' },
    { id: 'grn', label: 'Goods receipts', description: 'Receive ordered inventory and inspect inbound stock movements.' },
    { id: 'rtv-debit-notes', label: 'RTV & debit notes', description: 'Return rejected goods and issue supplier debit notes.' },
  ],
  inventory: [
    { id: 'overview', label: 'Stock overview', description: 'Real-time on-hand, reserved, and available stock across warehouses.' },
    { id: 'ledger', label: 'Stock ledger', description: 'Chronological stock movement history across items and bins.' },
    { id: 'valuation', label: 'Valuation', description: 'Weighted-average stock valuation and inventory balance report.' },
    { id: 'traceability', label: 'Recall & serials', description: 'End-to-end batch, heat, and serial genealogy lookup.' },
    { id: 'cycle-counts', label: 'Cycle counts', description: 'ABC Pareto classification and physical bin reconciliation.' },
    { id: 'reorder-alerts', label: 'Reorder alerts', description: 'Items below minimum stock or reorder point thresholds.' },
    { id: 'transfers', label: 'Transfers', description: 'Inter-warehouse and bin-to-bin inventory movements.' },
    { id: 'adjustments', label: 'Adjustments', description: 'Manual stock write-offs, corrections, and variance postings.' },
  ],
  manufacturing: [
    { id: 'production-orders', label: 'Production orders', description: 'Shop-floor execution, material issues, and output receipts.' },
    { id: 'scheduler', label: 'Scheduler', description: 'Finite-capacity Gantt timeline, blackouts, and ATP/CTP promises.' },
    { id: 'bom', label: 'Bill of materials', description: 'Multi-level product structures, revisions, and component quantities.' },
    { id: 'eco', label: 'Change orders', description: 'Engineering change reviews, BOM diffs, and revision cutovers.' },
    { id: 'routings', label: 'Routings', description: 'Work centers, machine rates, and sequential operation steps.' },
    { id: 'subcontract', label: 'Subcontract', description: 'Outsourced job-work challans, vendor receipts, and balances.' },
    { id: 'job-costing', label: 'Job costing', description: 'Planned vs. actual material, labor, overhead, and order margins.' },
    { id: 'mrp', label: 'MRP planner', description: 'Net demand against stock and open orders to generate POs and MOs.' },
    { id: 'engineering-projects', label: 'Engineering projects', description: 'ETO projects, WBS hierarchies, and milestone progress billing.' },
  ],
  quality: [
    { id: 'incoming-inspections', label: 'Incoming', description: 'Inspect received supplier lots before releasing stock to inventory.' },
    { id: 'in-process-qc', label: 'In-process QC', description: 'Operation-stage quality checks and rework dispositions.' },
    { id: 'finished-goods-inspections', label: 'Finished goods', description: 'Final output checks prior to warehouse receipt and dispatch.' },
    { id: 'ncr-capa', label: 'NCR & CAPA', description: 'Non-conformance tracking, root cause analysis, and corrective actions.' },
    { id: 'inspection-templates', label: 'Templates', description: 'Reusable inspection checklists, tolerances, and sampling criteria.' },
  ],
  finance: [
    { id: 'purchase-invoices', label: 'Purchase invoices', description: 'Supplier bills, 3-way matching, and payable balances.' },
    { id: 'sales-invoices', label: 'Sales invoices', description: 'Customer tax invoices, IRN/e-Way status, and receivables.' },
    { id: 'payments', label: 'Payments', description: 'Outgoing supplier settlements and payment allocations.' },
    { id: 'receipts', label: 'Receipts', description: 'Incoming customer payments and invoice reconciliations.' },
    { id: 'credit-notes', label: 'Credit notes', description: 'Customer returns, pricing adjustments, and GST credit notes.' },
    { id: 'expenses', label: 'Expenses', description: 'Operating expenses, categories, and direct cost postings.' },
    { id: 'customer-credit', label: 'Customer credit', description: 'Credit limits, exposure, and overdue aging across customers.' },
    { id: 'accounting', label: 'General ledger', description: 'Double-entry journals, chart of accounts, and financial statements.' },
    { id: 'gst-returns', label: 'GST returns', description: 'GSTR-1/3B JSON exports and NIC e-Invoice GSP settings.' },
  ],
  'master-data': [
    { id: 'items', label: 'Items', description: 'Products, raw materials, HSN/SAC codes, and tracking modes.' },
    { id: 'suppliers', label: 'Suppliers', description: 'Vendor directory, payment terms, and GST profiles.' },
    { id: 'warehouses', label: 'Warehouses', description: 'Storage sites, zones, racks, and bin locations.' },
    { id: 'customers', label: 'Customers', description: 'Client accounts, billing addresses, and credit limits.' },
    { id: 'price-lists', label: 'Price lists', description: 'Contract pricing rules, customer tiers, and effective dates.' },
  ],
}

export function getSidebarSubItem(moduleId: string, sectionId: string): SidebarSubItem | undefined {
  return SIDEBAR_SUB_ITEMS[moduleId]?.find((item) => item.id === sectionId)
}
