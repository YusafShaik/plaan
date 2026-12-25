import { ClipboardCheck, Factory, LayoutGrid, Package, ShoppingCart, Wrench } from 'lucide-react'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'

const salesTrend = [28, 43, 34, 60, 49, 65, 56, 75, 63, 88, 75, 96]

const pulse = [
  { label: 'Active production', value: '4', icon: Factory },
  { label: 'Material shortages', value: '1', icon: Package },
  { label: 'Equipment health', value: '8/9', icon: Wrench },
  { label: 'Pending QC', value: '2', icon: ClipboardCheck },
]

export function LandingWorkspacePreview() {
  return (
    <figure className="overflow-hidden rounded-[14px] border border-hairline bg-surface-1 text-left shadow-[0_28px_72px_-34px_rgba(23,23,33,0.28)]">
      <figcaption className="flex items-center justify-between gap-4 border-b border-hairline px-4 py-3 sm:px-6">
        <span className="text-sm font-medium text-ink">Mandren workspace</span>
        <span className="text-xs text-ink-subtle">Sample data</span>
      </figcaption>
      <div className="grid md:grid-cols-[180px_minmax(0,1fr)]">
        <div aria-hidden="true" className="hidden border-r border-hairline bg-surface-2/55 p-4 md:block">
          <div className="mb-5 flex items-center gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-soft text-[10px] font-semibold text-primary-hover">FW</span>
            <span className="text-[13px] font-semibold text-ink">Fieldwork Works</span>
          </div>
          {[{ label: 'Home', icon: LayoutGrid }, { label: 'Procurement', icon: ShoppingCart }, { label: 'Inventory', icon: Package }, { label: 'Manufacturing', icon: Factory }].map(({ label, icon: Icon }) => (
            <div key={label} className="flex items-center gap-2.5 rounded-md px-2 py-2 text-[13px] text-ink-subtle nth-2:bg-surface-3/70 nth-2:font-medium nth-2:text-ink">
              <Icon className="size-4 shrink-0" />
              {label}
            </div>
          ))}
        </div>
        <div className="grid gap-3 bg-surface-2/35 p-3 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] sm:gap-4 sm:p-5">
          <div className="rounded-xl border border-hairline bg-surface-1 p-4 sm:p-5">
            <p className="text-sm font-medium text-ink">Sales invoiced</p>
            <p className="mt-2 text-[clamp(1.65rem,3vw,2.4rem)] leading-tight tracking-[-0.045em] text-ink tabular-nums">₹2,48,500</p>
            <p className="mt-1 text-xs text-ink-subtle">Last 30 days</p>
            <div aria-hidden="true" className="mt-4 flex h-16 items-end gap-1.5 border-b border-hairline sm:h-20 sm:gap-2">
              {salesTrend.map((height, index) => (
                <span key={index} className="flex-1 rounded-t-[3px] bg-primary/25 last:bg-primary" style={{ height: `${height}%` }} />
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-hairline bg-surface-1 p-4 sm:p-5">
            <p className="text-sm font-medium text-ink">Pulse</p>
            <dl className="mt-2 divide-y divide-hairline/70">
              {pulse.map(({ label, value, icon: Icon }) => (
                <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <dt className="flex items-center gap-2 text-ink-subtle">
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    {label}
                  </dt>
                  <dd className="font-medium text-ink tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </figure>
  )
}

const reports = {
  stock: {
    title: 'Stock Summary',
    headings: ['Item', 'Status', 'Available'],
    rows: [
      { name: 'Bearing sleeve', detail: 'Main warehouse', status: 'Available', tone: 'success', amount: '240 ea' },
      { name: 'Drive housing', detail: 'Assembly store', status: 'Pending QC', tone: 'warning', amount: '36 ea' },
      { name: 'Seal kit', detail: 'Main warehouse', status: 'Low stock', tone: 'warning', amount: '12 ea' },
    ],
  },
  receivables: {
    title: 'Customer Outstanding',
    headings: ['Customer', 'Status', 'Outstanding'],
    rows: [
      { name: 'Horizon Fabrication', detail: 'INV-1042', status: 'Due in 7 days', tone: 'brand', amount: '₹64,800' },
      { name: 'Vantage Assembly', detail: 'INV-1038', status: 'Overdue', tone: 'destructive', amount: '₹28,500' },
      { name: 'Harbor Components', detail: 'INV-1045', status: 'Due in 14 days', tone: 'neutral', amount: '₹16,240' },
    ],
  },
} satisfies Record<string, {
  title: string
  headings: [string, string, string]
  rows: { name: string; detail: string; status: string; tone: BadgeVariant; amount: string }[]
}>

export function LandingReportPreview({ kind }: { kind: keyof typeof reports }) {
  const { title, headings, rows } = reports[kind]
  return (
    <figure className="mt-8 overflow-hidden rounded-[14px] border border-hairline bg-surface-1 text-left shadow-[0_18px_54px_-36px_rgba(23,23,33,0.24)] sm:mt-10">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-hairline bg-surface-2/65 px-4 py-3 sm:px-6">
        <span className="text-[15px] font-medium text-ink">{title}</span>
        <span className="text-xs text-ink-subtle">Sample data</span>
      </figcaption>
      <table className="w-full text-sm">
        <thead className="border-b border-hairline text-left text-xs text-ink-subtle">
          <tr>
            <th scope="col" className="px-3 py-3 font-normal sm:px-6">{headings[0]}</th>
            <th scope="col" className="px-2 py-3 font-normal sm:px-4">{headings[1]}</th>
            <th scope="col" className="px-3 py-3 text-right font-normal sm:px-6">{headings[2]}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline/70">
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="px-3 py-3 sm:px-6">
                <span className="block font-medium text-ink">{row.name}</span>
                <span className="text-xs text-ink-subtle">{row.detail}</span>
              </td>
              <td className="px-2 py-3 sm:px-4">
                <Badge variant={row.tone} size="sm" className="h-auto py-0.5 leading-tight whitespace-normal">{row.status}</Badge>
              </td>
              <td className="px-3 py-3 text-right font-medium whitespace-nowrap text-ink tabular-nums sm:px-6">{row.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
