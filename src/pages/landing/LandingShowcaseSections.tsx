import {
  BookOpen,
  CircleDollarSign,
  Factory,
  Package,
  QrCode,
  ShoppingCart,
} from 'lucide-react'
import { LandingReportPreview } from './LandingProductPreview'

const WORKSPACE_CHIPS = [
  { label: 'Procurement', icon: ShoppingCart },
  { label: 'Inventory', icon: Package },
  { label: 'Production', icon: Factory },
] as const

const WORKSPACE_MODES = [
  {
    label: 'Operations',
    detail: 'Procurement, inventory, manufacturing, quality & maintenance',
    icon: Factory,
  },
  {
    label: 'Sales',
    detail: 'Leads, sales orders, dispatch, customers & price lists',
    icon: CircleDollarSign,
  },
  {
    label: 'Books',
    detail: 'Invoices, payments, receipts, credit notes, ledger & GST',
    icon: BookOpen,
  },
] as const

export function LandingShowcaseSections() {
  return (
    <div className="bg-canvas">
      <section
        id="workspace"
        aria-labelledby="workspace-heading"
        className="mx-auto max-w-[1280px] px-5 pt-20 pb-14 sm:px-8 sm:pt-28 sm:pb-20"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
          <h2
            id="workspace-heading"
            className="text-[clamp(2.15rem,4.2vw,3.4rem)] leading-[1.03] font-normal tracking-[-0.05em] text-ink"
          >
            Your entire operation.
            <br />
            In one workspace.
          </h2>

          <div className="max-w-[490px] space-y-4 text-[15.5px] leading-[1.58] text-ink-subtle sm:text-[16.5px]">
            <p>
              Manage purchase orders, goods receipts, multi-warehouse stock, and batch expiry tracking in one clean system. Share live visibility across purchasing, stores, and plant teams.
            </p>
            <p>
              Run multi-level BOMs, finite-capacity scheduling, and MRP demand netting without juggling spreadsheets between departments.
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[13px] font-medium text-ink">
              {WORKSPACE_CHIPS.map((chip) => {
                const Icon = chip.icon
                return (
                  <span key={chip.label} className="inline-flex items-center gap-1.5">
                    <Icon className="size-3.5 stroke-[1.7] text-ink-subtle" aria-hidden="true" />
                    <span>{chip.label}</span>
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        <LandingReportPreview kind="stock" />
      </section>

      <section
        id="operations"
        aria-labelledby="operations-heading"
        className="mx-auto max-w-[1280px] px-5 pt-16 pb-16 sm:px-8 sm:pt-24 sm:pb-24"
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
          <h2
            id="operations-heading"
            className="text-[clamp(2.15rem,4.2vw,3.4rem)] leading-[1.03] font-normal tracking-[-0.05em] text-ink"
          >
            From raw lot
            <br />
            to balanced ledger.
          </h2>

          <div className="max-w-[490px] space-y-4 text-[15.5px] leading-[1.58] text-ink-subtle sm:text-[16.5px]">
            <p>
              Keep incoming and finished-goods quality gates, dispatch verification, and 3-way supplier invoice matching connected directly to stock movements.
            </p>
            <p>
              Close the loop with double-entry accounting, customer credit limits, sales returns, and Indian GST invoicing with GSTR-1/3B exports.
            </p>
          </div>
        </div>

        <LandingReportPreview kind="receivables" />

        {/* Centered micro-callout matching Tidy's cloud sync note */}
        <div className="mx-auto mt-12 flex max-w-[540px] flex-col items-start gap-2.5 sm:flex-row sm:items-start sm:gap-3.5">
          <QrCode className="mt-0.5 size-5 shrink-0 stroke-[1.6] text-ink-subtle" aria-hidden="true" />
          <div>
            <p className="text-[14px] font-medium text-ink">
              Shop-floor kiosk, built for intermittent networks.
            </p>
            <p className="mt-1 text-[13.5px] leading-[1.55] text-ink-subtle">
              Operators scan barcodes and record production updates directly on the floor. Actions queue locally when offline and sync cleanly when your workspace reconnects.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3 — Exact tidydesign.co calm tinted slab highlighting the app's 3 real modes */}
      <section
        id="flow-studio"
        aria-labelledby="flow-studio-heading"
        className="mx-auto max-w-[1280px] px-5 pt-4 pb-20 sm:px-8 sm:pb-28"
      >
        <div className="rounded-[14px] border border-hairline/80 bg-surface-2 px-7 py-12 sm:px-12 sm:py-16 lg:px-16">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start lg:gap-12">
            <div>
              <h2
                id="flow-studio-heading"
                className="text-[clamp(2rem,3.6vw,3rem)] leading-[1.06] font-normal tracking-[-0.045em] text-ink"
              >
                Three sections.
                <br />
                One workspace.
              </h2>
            </div>

            <div className="max-w-[540px] space-y-4 text-[15.5px] leading-[1.58] text-ink-subtle">
              <p>
                Every workspace in Mandren is organized into three focused sections—Operations, Sales, and Books—so teams stay on the workflows they actually own.
              </p>
              <p>
                Use Flow Studio to enable modules, approvals, and quality policies without changing code.
              </p>

              <div className="space-y-3.5 pt-4">
                {WORKSPACE_MODES.map((mode) => {
                  const Icon = mode.icon
                  return (
                    <div key={mode.label} className="flex items-start gap-3">
                      <Icon className="mt-0.5 size-4 shrink-0 stroke-[1.65] text-ink" aria-hidden="true" />
                      <div className="min-w-0">
                        <span className="text-[14px] font-medium text-ink">{mode.label}</span>
                        <span className="ml-2 text-[13.5px] text-ink-subtle">{mode.detail}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
