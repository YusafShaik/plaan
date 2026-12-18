export type ItemTrackingMode = 'NONE' | 'LOT' | 'SERIAL'
export type StockSerialStatus = 'IN_STOCK' | 'CONSUMED' | 'DISPATCHED' | 'SCRAPPED' | 'RETURNED'

export interface StockSerial {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  serialNumber: string
  lotCode: string | null
  warehouseId: number | null
  warehouseName: string | null
  status: StockSerialStatus
  sourceGrnId: number | null
  sourceGrnNumber: string | null
  sourceMoId: number | null
  sourceMoNumber: string | null
  consumedMoId: number | null
  consumedMoNumber: string | null
  dispatchId: number | null
  dispatchNumber: string | null
  customerId: number | null
  customerName: string | null
  createdAt: string
}

export interface BackwardTraceResponse {
  finishedGoodSerial: StockSerial
  sourceMoNumber: string | null
  sourceMoDate: string | null
  customerName: string | null
  dispatchNumber: string | null
  dispatchDate: string | null
  components: Array<{
    componentItemId: number
    componentItemCode: string
    componentItemName: string
    componentSerialNumber: string | null
    componentLotCode: string | null
    quantityUsed: number
    sourceGrnId: number | null
    sourceGrnNumber: string | null
    supplierName: string | null
    receiptDate: string | null
  }>
}

export interface ForwardTraceResponse {
  queryLotOrSerial: string
  originReceipts: Array<{
    grnId: number
    grnNumber: string
    receiptDate: string
    supplierName: string
    itemCode: string
    itemName: string
    lotCode: string
  }>
  productionOrders: Array<{
    productionOrderId: number
    orderNumber: string
    orderDate: string
    productCode: string
    productName: string
    status: string
  }>
  finishedGoodSerials: Array<{
    serialId: number
    serialNumber: string
    itemCode: string
    itemName: string
    status: StockSerialStatus
    orderNumber: string | null
    customerName: string | null
    dispatchNumber: string | null
  }>
  dispatches: Array<{
    dispatchId: number
    dispatchNumber: string
    dispatchDate: string
    customerId: number
    customerName: string
    serialNumbers: string[]
  }>
}
