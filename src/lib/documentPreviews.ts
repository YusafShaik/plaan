import type { BadgeVariant } from '../components/ui/Badge'
import type { DocumentPreviewData } from '../components/ui/DocumentPreviewModal'
import { formatMoney, formatQuantity, formatShortDate } from './format'
import { resolveGstBreakdown } from './tax'
import { procurementService } from '../services/procurementService'
import { salesService } from '../services/salesService'
import { dispatchService } from '../services/dispatchService'
import { manufacturingService } from '../services/manufacturingService'
import { financeService } from '../services/financeService'
import { qualityService } from '../services/qualityService'
import type { GoodsReceipt, PurchaseOrder } from '../types/procurement'
import type { SalesOrder } from '../types/sales'
import type { DispatchOrder } from '../types/dispatch'
import type { ProductionOrder } from '../types/manufacturing'
import type { PurchaseInvoice, SalesInvoice } from '../types/finance'
import type { FinishedGoodsInspection, IncomingInspection } from '../types/quality'

function statusMeta(raw: string): { label: string; variant: BadgeVariant } {
  const s = raw.toUpperCase()
  const label = s
    .split('_')
    .map((p) => (p ? p[0] + p.slice(1).toLowerCase() : ''))
    .join(' ')
  if (['COMPLETED', 'POSTED', 'PAID', 'CLOSED', 'FULLY_DISPATCHED', 'PASS'].includes(s)) {
    return { label, variant: 'success' }
  }
  if (
    [
      'ISSUED',
      'RELEASED',
      'CONFIRMED',
      'IN_PROGRESS',
      'PARTIALLY_RECEIVED',
      'PARTIALLY_DISPATCHED',
      'PARTIALLY_PAID',
    ].includes(s)
  ) {
    return { label, variant: 'info' }
  }
  if (['PENDING'].includes(s)) return { label, variant: 'warning' }
  if (['CANCELLED', 'FAIL', 'REJECTED'].includes(s)) return { label, variant: 'destructive' }
  return { label, variant: 'neutral' }
}

export function toPurchaseOrderPreview(
  po: PurchaseOrder,
  orgName: string,
  baseCurrency = 'INR'
): DocumentPreviewData {
  const ccy = po.currency || baseCurrency
  const st = statusMeta(po.status)
  const total = formatMoney(po.totalAmount, ccy)
  return {
    id: po.id,
    docType: 'Purchase Order',
    docNumber: po.poNumber,
    subtitle: 'Procurement & Supply Chain',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Order Total',
    heroAmount: total,
    heroHeadline: `${total} ${ccy}${po.expectedDeliveryDate ? ` expected ${formatShortDate(po.expectedDeliveryDate)}` : ''}`,
    metaRows: [
      { label: 'PO no.', value: po.poNumber, mono: true },
      { label: 'Order date', value: formatShortDate(po.orderDate), mono: true },
      { label: 'Expected', value: formatShortDate(po.expectedDeliveryDate), mono: true },
    ],
    leftParty: {
      eyebrow: 'Supplier',
      title: `${po.supplierName} (${po.supplierCode})`,
      lines: [`Receiving store: ${po.warehouseName} (${po.warehouseCode})`],
    },
    rightParty: {
      eyebrow: 'Deliver to',
      title: orgName,
      lines: [`Warehouse: ${po.warehouseName}`, `Currency: ${ccy}`],
    },
    columns: [
      { label: 'Description', align: 'left' },
      { label: 'UOM', align: 'center', widthClass: 'w-16' },
      { label: 'Qty', align: 'right', widthClass: 'w-20' },
      { label: 'Rate', align: 'right', widthClass: 'w-24' },
      { label: 'Amount', align: 'right', widthClass: 'w-28' },
    ],
    rows: (po.items || []).map((it) => ({
      cells: [
        { primary: it.itemName, secondary: it.itemCode, bold: true },
        { primary: it.unitOfMeasure, mono: true },
        { primary: formatQuantity(it.quantity), mono: true },
        { primary: formatMoney(it.unitPrice, ccy), mono: true },
        { primary: formatMoney(it.lineAmount, ccy), mono: true, bold: true },
      ],
    })),
    totals: [
      { label: 'Line items', value: String(po.items?.length ?? po.itemsCount ?? 0) },
      { label: `Total (${ccy})`, value: total, emphasis: true, dividerAbove: true },
    ],
    notesTitle: 'Notes & Instructions',
    notes: po.notes,
    signatures: ['Prepared By', 'Authorized Signatory'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'PO no.', value: po.poNumber, mono: true },
      { label: 'Order date', value: formatShortDate(po.orderDate) },
      { label: 'Expected delivery', value: formatShortDate(po.expectedDeliveryDate) },
      { label: 'Supplier', value: po.supplierName },
      { label: 'Warehouse', value: po.warehouseName },
      { label: 'Currency', value: ccy, mono: true },
    ],
    activity: [
      { label: 'Order created', meta: formatShortDate(po.createdAt), state: 'done' },
      {
        label: po.status === 'DRAFT' ? 'Awaiting issue to supplier' : `Status: ${st.label}`,
        meta: formatShortDate(po.updatedAt),
        state: po.status === 'DRAFT' ? 'active' : 'done',
      },
      {
        label: po.status === 'COMPLETED' ? 'Fully received' : 'Pending inbound receipt',
        state: po.status === 'COMPLETED' ? 'done' : 'pending',
      },
    ],
    pdfEndpoint: `/procurement/purchase-orders/${po.id}/pdf`,
    onDownloadPdf: () => procurementService.downloadPurchaseOrderPdf(po.id, po.poNumber),
  }
}

export function toGoodsReceiptPreview(
  grn: GoodsReceipt,
  orgName: string
): DocumentPreviewData {
  const st = statusMeta(grn.status)
  const totalQty = (grn.items || []).reduce((s, it) => s + (it.receivedQuantity ?? 0), 0)
  return {
    id: grn.id,
    docType: 'Goods Receipt Note',
    docNumber: grn.grnNumber,
    subtitle: 'Procurement & Inbound Receiving',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Total Received',
    heroAmount: `${formatQuantity(totalQty)} units`,
    heroHeadline: `${formatQuantity(totalQty)} units received against ${grn.poNumber}`,
    metaRows: [
      { label: 'GRN no.', value: grn.grnNumber, mono: true },
      { label: 'Receipt date', value: formatShortDate(grn.receiptDate), mono: true },
      { label: 'PO ref', value: grn.poNumber, mono: true },
    ],
    leftParty: {
      eyebrow: 'Supplier',
      title: `${grn.supplierName} (${grn.supplierCode})`,
      lines: [
        grn.deliveryNoteNumber ? `Delivery note: ${grn.deliveryNoteNumber}` : 'No delivery note ref',
      ],
    },
    rightParty: {
      eyebrow: 'Receiving warehouse',
      title: `${grn.warehouseName} (${grn.warehouseCode})`,
      lines: [`PO Status: ${statusMeta(grn.poStatus).label}`],
    },
    columns: [
      { label: 'Item', align: 'left' },
      { label: 'UOM', align: 'center', widthClass: 'w-14' },
      { label: 'Ordered', align: 'right', widthClass: 'w-20' },
      { label: 'Received', align: 'right', widthClass: 'w-20' },
      { label: 'Remaining', align: 'right', widthClass: 'w-20' },
    ],
    rows: (grn.items || []).map((it) => ({
      cells: [
        { primary: it.itemName, secondary: it.itemCode, bold: true },
        { primary: it.unitOfMeasure, mono: true },
        { primary: formatQuantity(it.orderedQuantity), mono: true },
        { primary: formatQuantity(it.receivedQuantity), mono: true, bold: true },
        { primary: formatQuantity(it.remainingQuantity), mono: true },
      ],
    })),
    notesTitle: 'Receiving Notes',
    notes: grn.notes,
    signatures: ['Received By', 'Quality Checked By'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'GRN no.', value: grn.grnNumber, mono: true },
      { label: 'Receipt date', value: formatShortDate(grn.receiptDate) },
      { label: 'PO ref', value: grn.poNumber, mono: true },
      { label: 'Supplier', value: grn.supplierName },
      { label: 'Warehouse', value: grn.warehouseName },
    ],
    activity: [
      { label: 'GRN logged', meta: formatShortDate(grn.createdAt), state: 'done' },
      {
        label: grn.status === 'POSTED' ? 'Stock posted to inventory' : `Status: ${st.label}`,
        meta: formatShortDate(grn.updatedAt),
        state: grn.status === 'POSTED' ? 'done' : 'active',
      },
    ],
    pdfEndpoint: `/procurement/goods-receipts/${grn.id}/pdf`,
    onDownloadPdf: () => procurementService.downloadGoodsReceiptPdf(grn.id, grn.grnNumber),
  }
}

export function toSalesOrderPreview(
  so: SalesOrder,
  orgName: string,
  baseCurrency = 'INR'
): DocumentPreviewData {
  const ccy = so.currency || baseCurrency
  const st = statusMeta(so.status)
  const total = formatMoney(so.totalAmount, ccy)
  return {
    id: so.id,
    docType: 'Sales Order',
    docNumber: so.orderNumber,
    subtitle: 'Order Confirmation & Commercial Terms',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Order Value',
    heroAmount: total,
    heroHeadline: `${total} ${ccy}${so.expectedDeliveryDate ? ` scheduled ${formatShortDate(so.expectedDeliveryDate)}` : ''}`,
    metaRows: [
      { label: 'Order no.', value: so.orderNumber, mono: true },
      { label: 'Order date', value: formatShortDate(so.orderDate), mono: true },
      { label: 'Expected', value: formatShortDate(so.expectedDeliveryDate), mono: true },
    ],
    leftParty: {
      eyebrow: 'From',
      title: orgName,
      lines: [
        `Dispatch store: ${so.warehouseName} (${so.warehouseCode})`,
        so.customerPoReference ? `Customer PO: ${so.customerPoReference}` : 'Direct sales order',
      ],
    },
    rightParty: {
      eyebrow: 'Bill / Ship to',
      title: `${so.customerName} (${so.customerCode})`,
      lines: [
        so.billingAddress || so.shippingAddress || 'Standard customer address',
      ],
    },
    columns: [
      { label: 'Description', align: 'left' },
      { label: 'UOM', align: 'center', widthClass: 'w-14' },
      { label: 'Qty', align: 'right', widthClass: 'w-20' },
      { label: 'Rate', align: 'right', widthClass: 'w-24' },
      { label: 'Amount', align: 'right', widthClass: 'w-28' },
    ],
    rows: (so.items || []).map((it) => ({
      cells: [
        { primary: it.itemName, secondary: it.itemCode, bold: true },
        { primary: it.unitOfMeasure, mono: true },
        { primary: formatQuantity(it.orderedQuantity), mono: true },
        { primary: formatMoney(it.unitPrice, ccy), mono: true },
        { primary: formatMoney(it.lineAmount, ccy), mono: true, bold: true },
      ],
    })),
    totals: [
      { label: 'Line items', value: String(so.items?.length ?? so.itemsCount ?? 0) },
      { label: `Total (${ccy})`, value: total, emphasis: true, dividerAbove: true },
    ],
    notesTitle: 'Commercial Notes',
    notes: so.notes,
    signatures: ['Prepared By', 'Customer Acknowledgment'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'Order no.', value: so.orderNumber, mono: true },
      { label: 'Order date', value: formatShortDate(so.orderDate) },
      { label: 'Customer', value: so.customerName },
      { label: 'Customer PO', value: so.customerPoReference || '—', mono: true },
      { label: 'Warehouse', value: so.warehouseName },
      { label: 'Currency', value: ccy, mono: true },
    ],
    activity: [
      { label: 'Order drafted', meta: formatShortDate(so.createdAt), state: 'done' },
      {
        label: so.status === 'DRAFT' ? 'Pending confirmation' : `Status: ${st.label}`,
        meta: formatShortDate(so.updatedAt),
        state: so.status === 'DRAFT' ? 'active' : 'done',
      },
      {
        label: so.status === 'FULLY_DISPATCHED' ? 'Dispatched in full' : 'Awaiting dispatch',
        state: so.status === 'FULLY_DISPATCHED' ? 'done' : 'pending',
      },
    ],
    pdfEndpoint: `/sales/orders/${so.id}/pdf`,
    onDownloadPdf: () => salesService.downloadSalesOrderPdf(so.id, so.orderNumber),
  }
}

export function toDispatchOrderPreview(
  d: DispatchOrder,
  orgName: string
): DocumentPreviewData {
  const st = statusMeta(d.status)
  return {
    id: d.id,
    docType: 'Delivery Challan',
    docNumber: d.dispatchNumber,
    subtitle: 'Packing Slip & Outbound Dispatch (Unpriced)',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Total Dispatched',
    heroAmount: `${formatQuantity(d.totalQuantityDispatched)} units`,
    heroHeadline: `${formatQuantity(d.totalQuantityDispatched)} units dispatched · SO ${d.salesOrderNumber}`,
    metaRows: [
      { label: 'Challan no.', value: d.dispatchNumber, mono: true },
      { label: 'Dispatch date', value: formatShortDate(d.dispatchDate), mono: true },
      { label: 'Sales order', value: d.salesOrderNumber, mono: true },
    ],
    leftParty: {
      eyebrow: 'Consignee / Ship to',
      title: `${d.customerName} (${d.customerCode})`,
      lines: [d.shippingAddress || 'Standard shipping address'],
    },
    rightParty: {
      eyebrow: 'Dispatch & Carrier',
      title: `${d.dispatchWarehouseName} (${d.dispatchWarehouseCode})`,
      lines: [
        d.transporterName ? `Carrier: ${d.transporterName}` : 'Carrier: —',
        d.vehicleNumber ? `Vehicle: ${d.vehicleNumber}` : 'Vehicle: —',
      ],
    },
    columns: [
      { label: 'Item', align: 'left' },
      { label: 'UOM', align: 'center', widthClass: 'w-14' },
      { label: 'Ordered', align: 'right', widthClass: 'w-20' },
      { label: 'Dispatched', align: 'right', widthClass: 'w-22' },
      { label: 'Remaining', align: 'right', widthClass: 'w-20' },
    ],
    rows: (d.items || []).map((it) => ({
      cells: [
        { primary: it.itemName, secondary: it.itemCode, bold: true },
        { primary: it.unitOfMeasure, mono: true },
        { primary: formatQuantity(it.orderedQuantity), mono: true },
        { primary: formatQuantity(it.dispatchQuantity), mono: true, bold: true },
        { primary: formatQuantity(it.remainingQuantity), mono: true },
      ],
    })),
    notesTitle: 'Dispatch Instructions',
    notes: d.notes,
    signatures: ['Dispatched By', 'Carrier / Driver', 'Received In Good Condition'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'Dispatch no.', value: d.dispatchNumber, mono: true },
      { label: 'Sales order', value: d.salesOrderNumber, mono: true },
      { label: 'Customer', value: d.customerName },
      { label: 'Transporter', value: d.transporterName || '—' },
      { label: 'Vehicle #', value: d.vehicleNumber || '—', mono: true },
    ],
    activity: [
      { label: 'Packing slip created', meta: formatShortDate(d.createdAt), state: 'done' },
      {
        label: d.status === 'POSTED' ? 'Dispatched & stock deducted' : 'Draft packing slip',
        meta: formatShortDate(d.postedAt || d.updatedAt),
        state: d.status === 'POSTED' ? 'done' : 'active',
      },
    ],
    pdfEndpoint: `/dispatch/orders/${d.id}/pdf`,
    onDownloadPdf: () => dispatchService.downloadDispatchOrderPdf(d.id, d.dispatchNumber),
  }
}

export function toProductionOrderPreview(
  mo: ProductionOrder,
  orgName: string
): DocumentPreviewData {
  const st = statusMeta(mo.status)
  const target = `${formatQuantity(mo.productionQuantity)} ${mo.unitOfMeasure}`
  return {
    id: mo.id,
    docType: 'Production Job Traveler',
    docNumber: mo.orderNumber,
    subtitle: 'Shop-Floor Work Order & BOM Pick List',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Target Output',
    heroAmount: target,
    heroHeadline: `${mo.productName} · ${target}`,
    metaRows: [
      { label: 'Order no.', value: mo.orderNumber, mono: true },
      { label: 'Order date', value: formatShortDate(mo.orderDate), mono: true },
      { label: 'BOM ref', value: mo.bomCode, mono: true },
    ],
    leftParty: {
      eyebrow: 'Finished product',
      title: `${mo.productName} (${mo.productCode})`,
      lines: [
        `Target: ${target}`,
        `Received: ${formatQuantity(mo.receivedQuantity ?? 0)} ${mo.unitOfMeasure}`,
        `FG Store: ${mo.finishedGoodsWarehouseName}`,
      ],
    },
    rightParty: {
      eyebrow: 'Source stores & schedule',
      title: `${mo.sourceWarehouseName} (${mo.sourceWarehouseCode})`,
      lines: [
        `Start: ${formatShortDate(mo.plannedStartDate)}`,
        `End: ${formatShortDate(mo.plannedEndDate)}`,
      ],
    },
    columns: [
      { label: 'Component material', align: 'left' },
      { label: 'UOM', align: 'center', widthClass: 'w-14' },
      { label: 'Required', align: 'right', widthClass: 'w-20' },
      { label: 'Issued', align: 'right', widthClass: 'w-20' },
      { label: 'Consumed', align: 'right', widthClass: 'w-20' },
    ],
    rows: (mo.items || []).map((it) => ({
      cells: [
        { primary: it.materialName, secondary: it.materialCode, bold: true },
        { primary: it.unitOfMeasure, mono: true },
        { primary: formatQuantity(it.requiredQuantity), mono: true },
        { primary: formatQuantity(it.issuedQuantity ?? 0), mono: true },
        { primary: formatQuantity(it.consumedQuantity ?? 0), mono: true, bold: true },
      ],
    })),
    notesTitle: 'Shop-Floor Instructions',
    notes: mo.notes ?? undefined,
    signatures: ['Stores Issue', 'Production Supervisor', 'QC Release'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'Order no.', value: mo.orderNumber, mono: true },
      { label: 'Product', value: mo.productName },
      { label: 'BOM code', value: mo.bomCode, mono: true },
      { label: 'Source store', value: mo.sourceWarehouseName },
      { label: 'FG store', value: mo.finishedGoodsWarehouseName },
    ],
    activity: [
      { label: 'Job order planned', meta: formatShortDate(mo.createdAt), state: 'done' },
      {
        label: mo.status === 'DRAFT' ? 'Pending shop release' : `Status: ${st.label}`,
        meta: formatShortDate(mo.updatedAt),
        state: mo.status === 'DRAFT' ? 'active' : 'done',
      },
      {
        label: mo.completedDate ? 'Production completed' : 'Awaiting completion',
        meta: mo.completedDate ? formatShortDate(mo.completedDate) : undefined,
        state: mo.completedDate ? 'done' : 'pending',
      },
    ],
    pdfEndpoint: `/manufacturing/production-orders/${mo.id}/pdf`,
    onDownloadPdf: () => manufacturingService.downloadProductionOrderPdf(mo.id, mo.orderNumber),
  }
}

export function toPurchaseInvoicePreview(
  inv: PurchaseInvoice,
  orgName: string,
  baseCurrency = 'INR',
  orgGstin?: string | null
): DocumentPreviewData {
  const docSt = statusMeta(inv.status)
  const gst = resolveGstBreakdown(inv.taxAmount, orgGstin, inv.supplierTaxId)
  const serverCgst = inv.cgstAmount ?? gst.cgst
  const serverSgst = inv.sgstAmount ?? gst.sgst
  const serverIgst = inv.igstAmount ?? gst.igst
  const isInterstate = inv.gstMode ? inv.gstMode === 'INTERSTATE' : gst.mode === 'INTERSTATE'
  const paySt = inv.status === 'POSTED' ? statusMeta(inv.paymentStatus) : docSt
  const outstanding = formatMoney(inv.outstandingAmount, baseCurrency)
  const taxTotals: DocumentPreviewData['totals'] = [
    ...(inv.discountAmount && inv.discountAmount > 0
      ? [{ label: 'Discount', value: `-${formatMoney(inv.discountAmount, baseCurrency)}` }]
      : []),
    { label: 'Taxable subtotal', value: formatMoney(inv.subtotal, baseCurrency) },
    ...(isInterstate
      ? [{ label: 'IGST', value: formatMoney(serverIgst, baseCurrency) }]
      : [
          { label: 'CGST', value: formatMoney(serverCgst, baseCurrency) },
          { label: 'SGST', value: formatMoney(serverSgst, baseCurrency) },
        ]),
    { label: 'Invoice total', value: formatMoney(inv.totalAmount, baseCurrency), emphasis: true },
    { label: 'Amount paid', value: formatMoney(inv.paidAmount, baseCurrency) },
    { label: 'Outstanding', value: outstanding, emphasis: true, dividerAbove: true },
  ]
  const hsnSubTable =
    inv.hsnSummary && inv.hsnSummary.length > 0
      ? [
          {
            title: 'HSN / SAC Tax Summary',
            columns: [
              { label: 'HSN / SAC', align: 'left' as const },
              { label: 'Taxable', align: 'right' as const, widthClass: 'w-24' },
              { label: 'GST %', align: 'right' as const, widthClass: 'w-16' },
              { label: 'CGST', align: 'right' as const, widthClass: 'w-20' },
              { label: 'SGST', align: 'right' as const, widthClass: 'w-20' },
              { label: 'IGST', align: 'right' as const, widthClass: 'w-20' },
            ],
            rows: inv.hsnSummary.map((h) => ({
              cells: [
                { primary: h.hsnCode, mono: true },
                { primary: formatMoney(h.taxableAmount, baseCurrency), mono: true },
                { primary: `${h.gstPercent}%`, mono: true },
                { primary: formatMoney(h.cgstAmount, baseCurrency), mono: true },
                { primary: formatMoney(h.sgstAmount, baseCurrency), mono: true },
                { primary: formatMoney(h.igstAmount, baseCurrency), mono: true },
              ],
            })),
          },
        ]
      : undefined
  return {
    id: inv.id,
    docType: 'Purchase Invoice',
    docNumber: inv.invoiceNumber,
    subtitle: 'Accounts Payable & Supplier Billing',
    orgName,
    statusLabel: paySt.label,
    statusVariant: paySt.variant,
    heroLabel: 'Outstanding Payable',
    heroAmount: outstanding,
    heroHeadline: `${outstanding} ${baseCurrency}${inv.paymentDueDate ? ` due ${formatShortDate(inv.paymentDueDate)}` : ''}`,
    metaRows: [
      { label: 'Invoice no.', value: inv.invoiceNumber, mono: true },
      { label: 'Issued', value: formatShortDate(inv.invoiceDate), mono: true },
      { label: 'Due', value: formatShortDate(inv.paymentDueDate), mono: true },
    ],
    leftParty: {
      eyebrow: 'Supplier',
      title: `${inv.supplierName} (${inv.supplierCode})`,
      lines: [`Supplier bill #: ${inv.supplierInvoiceNumber}`, `PO / GRN: ${inv.poNumber} / ${inv.grnNumber}`],
    },
    rightParty: {
      eyebrow: 'Billed to',
      title: orgName,
      lines: [`Status: ${docSt.label}`, `Payment: ${paySt.label}`],
    },
    columns: [
      { label: 'Description', align: 'left' },
      { label: 'HSN', align: 'center', widthClass: 'w-16' },
      { label: 'Qty', align: 'right', widthClass: 'w-16' },
      { label: 'Rate', align: 'right', widthClass: 'w-20' },
      { label: 'GST', align: 'right', widthClass: 'w-14' },
      { label: 'Total', align: 'right', widthClass: 'w-24' },
    ],
    rows: (inv.items || []).map((it) => ({
      cells: [
        {
          primary: it.itemName,
          secondary: `${it.itemCode} · ${it.unitOfMeasure}${it.discountAmount ? ` · Disc ${formatMoney(it.discountAmount, baseCurrency)}` : ''}`,
          bold: true,
        },
        { primary: it.hsnCode || '—', mono: true },
        { primary: formatQuantity(it.quantity), mono: true },
        { primary: formatMoney(it.unitPrice, baseCurrency), mono: true },
        { primary: `${it.gstPercent ?? 0}%`, mono: true },
        { primary: formatMoney(it.lineTotal ?? it.lineAmount, baseCurrency), mono: true, bold: true },
      ],
    })),
    subTables: hsnSubTable,
    totals: taxTotals,
    notesTitle: 'Billing Notes',
    notes: inv.notes,
    signatures: ['Verified By', 'Authorized Signatory'],
    inspectorDetails: [
      { label: 'Status', value: paySt.label },
      { label: 'Invoice no.', value: inv.invoiceNumber, mono: true },
      { label: 'Supplier bill #', value: inv.supplierInvoiceNumber, mono: true },
      { label: 'Supplier', value: inv.supplierName },
      { label: 'PO / GRN', value: `${inv.poNumber} / ${inv.grnNumber}`, mono: true },
      { label: 'Due date', value: formatShortDate(inv.paymentDueDate) },
    ],
    activity: [
      { label: 'Bill recorded', meta: formatShortDate(inv.createdAt), state: 'done' },
      {
        label: inv.status === 'POSTED' ? 'Posted to payables' : 'Draft awaiting post',
        meta: formatShortDate(inv.invoiceDate),
        state: inv.status === 'POSTED' ? 'done' : 'active',
      },
      {
        label:
          inv.outstandingAmount <= 0
            ? 'Settled in full'
            : `Balance due ${formatShortDate(inv.paymentDueDate)}`,
        state: inv.outstandingAmount <= 0 ? 'done' : 'pending',
      },
    ],
    pdfEndpoint: `/finance/purchase-invoices/${inv.id}/pdf`,
    onDownloadPdf: () => financeService.downloadPdf(inv.id, inv.invoiceNumber),
  }
}

export function toSalesInvoicePreview(
  inv: SalesInvoice,
  orgName: string,
  baseCurrency = 'INR',
  orgGstin?: string | null
): DocumentPreviewData {
  const docSt = statusMeta(inv.status)
  const paySt = inv.status === 'POSTED' ? statusMeta(inv.paymentStatus) : docSt
  const outstanding = formatMoney(inv.outstandingAmount, baseCurrency)
  const gst = resolveGstBreakdown(inv.taxAmount, orgGstin, inv.customerTaxId)
  const serverCgst = inv.cgstAmount ?? gst.cgst
  const serverSgst = inv.sgstAmount ?? gst.sgst
  const serverIgst = inv.igstAmount ?? gst.igst
  const isInterstate = inv.gstMode ? inv.gstMode === 'INTERSTATE' : gst.mode === 'INTERSTATE'
  const salesTotals: DocumentPreviewData['totals'] = [
    ...(inv.discountAmount && inv.discountAmount > 0
      ? [{ label: 'Discount', value: `-${formatMoney(inv.discountAmount, baseCurrency)}` }]
      : []),
    { label: 'Taxable subtotal', value: formatMoney(inv.subtotal, baseCurrency) },
    ...(isInterstate
      ? [{ label: 'IGST', value: formatMoney(serverIgst, baseCurrency) }]
      : [
          { label: 'CGST', value: formatMoney(serverCgst, baseCurrency) },
          { label: 'SGST', value: formatMoney(serverSgst, baseCurrency) },
        ]),
    { label: 'Invoice total', value: formatMoney(inv.totalAmount, baseCurrency), emphasis: true },
    { label: 'Amount received', value: formatMoney(inv.receivedAmount, baseCurrency) },
    { label: 'Balance due', value: outstanding, emphasis: true, dividerAbove: true },
  ]
  const salesHsnSubTable =
    inv.hsnSummary && inv.hsnSummary.length > 0
      ? [
          {
            title: 'HSN / SAC Tax Summary',
            columns: [
              { label: 'HSN / SAC', align: 'left' as const },
              { label: 'Taxable', align: 'right' as const, widthClass: 'w-24' },
              { label: 'GST %', align: 'right' as const, widthClass: 'w-16' },
              { label: 'CGST', align: 'right' as const, widthClass: 'w-20' },
              { label: 'SGST', align: 'right' as const, widthClass: 'w-20' },
              { label: 'IGST', align: 'right' as const, widthClass: 'w-20' },
            ],
            rows: inv.hsnSummary.map((h) => ({
              cells: [
                { primary: h.hsnCode, mono: true },
                { primary: formatMoney(h.taxableAmount, baseCurrency), mono: true },
                { primary: `${h.gstPercent}%`, mono: true },
                { primary: formatMoney(h.cgstAmount, baseCurrency), mono: true },
                { primary: formatMoney(h.sgstAmount, baseCurrency), mono: true },
                { primary: formatMoney(h.igstAmount, baseCurrency), mono: true },
              ],
            })),
          },
        ]
      : undefined
  return {
    id: inv.id,
    docType: 'Sales Invoice',
    docNumber: inv.invoiceNumber,
    subtitle: 'Accounts Receivable & Tax Invoice',
    orgName,
    statusLabel: paySt.label,
    statusVariant: paySt.variant,
    heroLabel: 'Balance Due',
    heroAmount: outstanding,
    heroHeadline: `${outstanding} ${baseCurrency}${inv.paymentDueDate ? ` due ${formatShortDate(inv.paymentDueDate)}` : ''}`,
    metaRows: [
      { label: 'Invoice no.', value: inv.invoiceNumber, mono: true },
      { label: 'Issued', value: formatShortDate(inv.invoiceDate), mono: true },
      { label: 'Due', value: formatShortDate(inv.paymentDueDate), mono: true },
    ],
    leftParty: {
      eyebrow: 'From',
      title: orgName,
      lines: inv.dispatchOrderId == null
        ? ['Project milestone']
        : [`Sales order: ${inv.salesOrderNumber}`, `Dispatch ref: ${inv.dispatchNumber}`],
    },
    rightParty: {
      eyebrow: 'Bill to',
      title: `${inv.customerName} (${inv.customerCode})`,
      lines: [inv.billingAddress || inv.shippingAddress || 'Standard customer address'],
    },
    columns: [
      { label: 'Description', align: 'left' },
      { label: 'HSN', align: 'center', widthClass: 'w-16' },
      { label: 'Qty', align: 'right', widthClass: 'w-16' },
      { label: 'Rate', align: 'right', widthClass: 'w-20' },
      { label: 'GST', align: 'right', widthClass: 'w-14' },
      { label: 'Total', align: 'right', widthClass: 'w-24' },
    ],
    rows: (inv.items || []).map((it) => ({
      cells: [
        {
          primary: it.itemName,
          secondary: `${it.itemCode} · ${it.unitOfMeasure}${it.discountAmount ? ` · Disc ${formatMoney(it.discountAmount, baseCurrency)}` : ''}`,
          bold: true,
        },
        { primary: it.hsnCode || '—', mono: true },
        { primary: formatQuantity(it.quantity), mono: true },
        { primary: formatMoney(it.unitPrice, baseCurrency), mono: true },
        { primary: `${it.gstPercent ?? 0}%`, mono: true },
        { primary: formatMoney(it.lineTotal ?? it.lineAmount, baseCurrency), mono: true, bold: true },
      ],
    })),
    subTables: salesHsnSubTable,
    totals: salesTotals,
    notesTitle: 'Payment details',
    notes: inv.notes,
    signatures: ['Prepared By', 'Authorized Signatory'],
    inspectorDetails: [
      { label: 'Status', value: paySt.label },
      { label: 'Invoice no.', value: inv.invoiceNumber, mono: true },
      ...(inv.salesOrderNumber ? [{ label: 'Sales order', value: inv.salesOrderNumber, mono: true }] : []),
      ...(inv.dispatchNumber ? [{ label: 'Dispatch ref', value: inv.dispatchNumber, mono: true }] : []),
      { label: 'Customer', value: inv.customerName },
      { label: 'Due date', value: formatShortDate(inv.paymentDueDate) },
    ],
    activity: [
      { label: 'Invoice issued', meta: formatShortDate(inv.invoiceDate), state: 'done' },
      {
        label: inv.status === 'POSTED' ? 'Posted to receivables' : 'Draft awaiting post',
        meta: formatShortDate(inv.updatedAt),
        state: inv.status === 'POSTED' ? 'done' : 'active',
      },
      {
        label:
          inv.outstandingAmount <= 0
            ? 'Payment settled'
            : `Waiting for payment · due ${formatShortDate(inv.paymentDueDate)}`,
        state: inv.outstandingAmount <= 0 ? 'done' : 'pending',
      },
    ],
    pdfEndpoint: `/finance/sales-invoices/${inv.id}/pdf`,
    onDownloadPdf: () => financeService.downloadSalesInvoicePdf(inv.id, inv.invoiceNumber),
  }
}

export function toIncomingInspectionPreview(
  i: IncomingInspection,
  orgName: string
): DocumentPreviewData {
  const st = statusMeta(i.status)
  const qty = `${formatQuantity(i.receivedQuantity)} ${i.unitOfMeasure}`
  return {
    id: i.id,
    docType: 'Incoming Inspection Report',
    docNumber: i.inspectionNumber,
    subtitle: 'Inbound Quality Gate & Material Disposition',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Lot Quantity',
    heroAmount: qty,
    heroHeadline: `${i.itemName} · Accepted ${formatQuantity(i.acceptedQuantity ?? 0)} / ${qty}`,
    metaRows: [
      { label: 'Inspection no.', value: i.inspectionNumber, mono: true },
      { label: 'Inspection date', value: formatShortDate(i.inspectionDate), mono: true },
      { label: 'GRN ref', value: i.grnNumber, mono: true },
    ],
    leftParty: {
      eyebrow: 'Material & Supplier',
      title: `${i.itemName} (${i.itemCode})`,
      lines: [`Supplier: ${i.supplierName}`, `Store: ${i.warehouseName}`],
    },
    rightParty: {
      eyebrow: 'Lot Disposition',
      title: `Decision: ${st.label}`,
      lines: [
        `Accepted: ${formatQuantity(i.acceptedQuantity ?? 0)} ${i.unitOfMeasure}`,
        `Rejected: ${formatQuantity(i.rejectedQuantity ?? 0)} ${i.unitOfMeasure}`,
        `Inspector: ${i.inspectedByName || 'Pending'}`,
      ],
    },
    columns: [
      { label: 'Parameter', align: 'left' },
      { label: 'Acceptance criteria', align: 'left' },
      { label: 'Result', align: 'center', widthClass: 'w-24' },
    ],
    rows: (i.parameters || []).map((p) => ({
      cells: [
        { primary: p.parameterName, bold: true },
        { primary: p.acceptanceCriteria },
        {
          primary: p.result ? p.result : 'Pending',
          tone: p.result === 'PASS' ? 'success' : p.result === 'FAIL' ? 'destructive' : 'neutral',
        },
      ],
    })),
    notesTitle: 'QC Remarks',
    notes: i.remarks ?? undefined,
    signatures: ['QC Inspector', 'Quality Manager Approval'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'Inspection #', value: i.inspectionNumber, mono: true },
      { label: 'GRN ref', value: i.grnNumber, mono: true },
      { label: 'Supplier', value: i.supplierName },
      { label: 'Template', value: i.templateCode || 'Standard', mono: true },
      { label: 'Inspector', value: i.inspectedByName || 'Pending' },
    ],
    activity: [
      { label: 'Lot queued from GRN', meta: formatShortDate(i.createdAt), state: 'done' },
      {
        label: i.status === 'COMPLETED' ? 'Inspection signed off' : 'Inspection in progress',
        meta: formatShortDate(i.inspectionDate || i.updatedAt),
        state: i.status === 'COMPLETED' ? 'done' : 'active',
      },
    ],
    pdfEndpoint: `/quality/incoming-inspections/${i.id}/pdf`,
    onDownloadPdf: () =>
      qualityService.downloadIncomingInspectionPdf(i.id, i.inspectionNumber),
  }
}

export function toFinishedGoodsInspectionPreview(
  i: FinishedGoodsInspection,
  orgName: string
): DocumentPreviewData {
  const st = statusMeta(i.status)
  const qty = `${formatQuantity(i.receivedQuantity)} ${i.unitOfMeasure}`
  return {
    id: i.id,
    docType: 'Final QC & CoA',
    docNumber: i.inspectionNumber,
    subtitle: 'Finished Goods Quality Release',
    orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: 'Batch Quantity',
    heroAmount: qty,
    heroHeadline: `${i.itemName} · Accepted ${formatQuantity(i.acceptedQuantity ?? 0)} / ${qty}`,
    metaRows: [
      { label: 'Inspection no.', value: i.inspectionNumber, mono: true },
      { label: 'Inspection date', value: formatShortDate(i.inspectionDate), mono: true },
      { label: 'Prod. order', value: i.productionOrderNumber, mono: true },
    ],
    leftParty: {
      eyebrow: 'Finished product',
      title: `${i.itemName} (${i.itemCode})`,
      lines: [
        `Receipt: ${i.productionReceiptNumber}`,
        `Warehouse: ${i.warehouseName}`,
      ],
    },
    rightParty: {
      eyebrow: 'Release Summary',
      title: `Status: ${st.label}`,
      lines: [
        `Accepted: ${formatQuantity(i.acceptedQuantity ?? 0)} ${i.unitOfMeasure}`,
        `Rejected: ${formatQuantity(i.rejectedQuantity ?? 0)} ${i.unitOfMeasure}`,
        `Inspector: ${i.inspectedByName || 'Pending'}`,
      ],
    },
    columns: [
      { label: 'QC Parameter', align: 'left' },
      { label: 'Specification / Criteria', align: 'left' },
      { label: 'Result', align: 'center', widthClass: 'w-24' },
    ],
    rows: (i.parameters || []).map((p) => ({
      cells: [
        { primary: p.parameterName, bold: true },
        { primary: p.acceptanceCriteria },
        {
          primary: p.result ? p.result : 'Pending',
          tone: p.result === 'PASS' ? 'success' : p.result === 'FAIL' ? 'destructive' : 'neutral',
        },
      ],
    })),
    notesTitle: 'QA Release Notes',
    notes: i.remarks ?? undefined,
    signatures: ['QC Inspector', 'QA Head Sign-off'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: 'Inspection #', value: i.inspectionNumber, mono: true },
      { label: 'Prod. order', value: i.productionOrderNumber, mono: true },
      { label: 'Prod. receipt', value: i.productionReceiptNumber, mono: true },
      { label: 'Warehouse', value: i.warehouseName },
      { label: 'Inspector', value: i.inspectedByName || 'Pending' },
    ],
    activity: [
      { label: 'Batch received for QC', meta: formatShortDate(i.createdAt), state: 'done' },
      {
        label: i.status === 'COMPLETED' ? 'QA release completed' : 'Awaiting sign-off',
        meta: formatShortDate(i.inspectionDate || i.updatedAt),
        state: i.status === 'COMPLETED' ? 'done' : 'active',
      },
    ],
    pdfEndpoint: `/quality/finished-goods-inspections/${i.id}/pdf`,
    onDownloadPdf: () =>
      qualityService.downloadFinishedGoodsInspectionPdf(i.id, i.inspectionNumber),
  }
}

export function toSettlementPreview(params: {
  id: number
  kind: 'receipt' | 'payment'
  number: string
  date: string
  invoiceNumber: string
  partyName: string
  paymentMethodLabel: string
  paymentReference?: string
  invoiceTotal: number
  amount: number
  outstandingAmount: number
  notes?: string
  status: 'DRAFT' | 'POSTED'
  orgName: string
  currency?: string
  onDownloadPdf: () => Promise<void>
}): DocumentPreviewData {
  const isReceipt = params.kind === 'receipt'
  const ccy = params.currency || 'INR'
  const st = statusMeta(params.status)
  const amtFormatted = formatMoney(params.amount, ccy)
  return {
    id: params.id,
    docType: isReceipt ? 'Payment Receipt Advice' : 'Remittance Advice',
    docNumber: params.number,
    subtitle: isReceipt
      ? 'Accounts Receivable Settlement'
      : 'Accounts Payable Settlement',
    orgName: params.orgName,
    statusLabel: st.label,
    statusVariant: st.variant,
    heroLabel: isReceipt ? 'Amount Received' : 'Amount Paid',
    heroAmount: amtFormatted,
    heroHeadline: `${amtFormatted} ${ccy} ${isReceipt ? 'received on' : 'remitted on'} ${formatShortDate(params.date)}`,
    metaRows: [
      { label: isReceipt ? 'Receipt no.' : 'Payment no.', value: params.number, mono: true },
      { label: 'Settlement date', value: formatShortDate(params.date), mono: true },
      { label: 'Method', value: params.paymentMethodLabel },
    ],
    leftParty: {
      eyebrow: isReceipt ? 'Received from' : 'Paid to',
      title: params.partyName,
      lines: [`Reference: ${params.paymentReference || '—'}`],
    },
    rightParty: {
      eyebrow: isReceipt ? 'Issued by' : 'Paid by',
      title: params.orgName,
      lines: [`Against invoice: ${params.invoiceNumber}`],
    },
    columns: [
      { label: 'Invoice #', align: 'left' },
      { label: 'Invoice total', align: 'right', widthClass: 'w-28' },
      { label: isReceipt ? 'This receipt' : 'This payment', align: 'right', widthClass: 'w-28' },
      { label: 'Current balance', align: 'right', widthClass: 'w-28' },
    ],
    rows: [
      {
        cells: [
          { primary: params.invoiceNumber, mono: true, bold: true },
          { primary: formatMoney(params.invoiceTotal, ccy), mono: true },
          { primary: amtFormatted, mono: true, bold: true },
          { primary: formatMoney(params.outstandingAmount, ccy), mono: true },
        ],
      },
    ],
    totals: [
      { label: 'Invoice total', value: formatMoney(params.invoiceTotal, ccy) },
      { label: 'Outstanding balance', value: formatMoney(params.outstandingAmount, ccy) },
      {
        label: isReceipt ? 'Amount received' : 'Amount paid',
        value: amtFormatted,
        emphasis: true,
        dividerAbove: true,
      },
    ],
    notesTitle: 'Settlement Notes',
    notes: params.notes,
    signatures: [isReceipt ? 'Accounts Receivable' : 'Accounts Payable', 'Authorized Signatory'],
    inspectorDetails: [
      { label: 'Status', value: st.label },
      { label: isReceipt ? 'Receipt #' : 'Payment #', value: params.number, mono: true },
      { label: 'Invoice #', value: params.invoiceNumber, mono: true },
      { label: isReceipt ? 'Customer' : 'Supplier', value: params.partyName },
      { label: 'Method', value: params.paymentMethodLabel },
      { label: 'Ref #', value: params.paymentReference || '—', mono: true },
    ],
    activity: [
      {
        label: isReceipt ? 'Receipt drafted' : 'Remittance drafted',
        meta: formatShortDate(params.date),
        state: 'done',
      },
      {
        label: params.status === 'POSTED' ? 'Posted & invoice updated' : 'Awaiting post',
        state: params.status === 'POSTED' ? 'done' : 'active',
      },
    ],
    pdfEndpoint: isReceipt
      ? `/finance/customer-receipts/${params.id}/pdf`
      : `/finance/supplier-payments/${params.id}/pdf`,
    onDownloadPdf: params.onDownloadPdf,
  }
}
