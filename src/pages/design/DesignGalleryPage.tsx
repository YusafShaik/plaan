import { useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  FilterToolbar,
  Input,
  KpiCard,
  KpiCardGrid,
  Label,
  ListPageShell,
  PageHeader,
  Panel,
  SearchInput,
  SummaryStrip,
  Switch,
  UnderlineTabs,
} from '../../components/ui'

/**
 * Visual QA surface for Mercury kit primitives.
 * Route: #/design-system
 */
export function DesignGalleryPage() {
  const [chip, setChip] = useState('all')
  const [tab, setTab] = useState('buttons')
  const [on, setOn] = useState(true)
  const [checked, setChecked] = useState(true)
  const [search, setSearch] = useState('')

  return (
    <div className="space-y-8 pb-16">
      <PageHeader
        eyebrow="Mercury"
        title="Design system gallery"
        description="Light-only primitives. Source: mercury.design.md + Mobbin Mercury web screens."
      />

      <UnderlineTabs
        items={[
          { id: 'buttons', label: 'Buttons' },
          { id: 'fields', label: 'Fields' },
          { id: 'feedback', label: 'Feedback' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'buttons' && (
        <Panel className="space-y-4 p-6">
          <h2 className="text-card-title text-ink">Buttons</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="success">Success</Button>
            <Button variant="primary" size="sm">
              Small
            </Button>
            <Button variant="primary" isLoading>
              Loading
            </Button>
          </div>
          <FilterToolbar
            options={[
              { id: 'all', label: 'All' },
              { id: 'open', label: 'Open' },
              { id: 'done', label: 'Done' },
            ]}
            value={chip}
            onChange={setChip}
          />
          <ListPageShell
            className="pt-4"
            title="Example list"
            description="Mercury list composition preview."
            actions={<Button size="sm">New item</Button>}
            toolbar={
              <>
                <SearchInput value={search} onChange={setSearch} />
                <FilterToolbar
                  options={[
                    { id: 'all', label: 'All statuses' },
                    { id: 'open', label: 'Open' },
                  ]}
                  value={chip}
                  onChange={setChip}
                />
              </>
            }
            metrics={
              <SummaryStrip
                items={[
                  { label: 'Net change', value: '12' },
                  { label: 'Open', value: '4', tone: 'info' },
                  { label: 'Done', value: '28', tone: 'success' },
                ]}
              />
            }
          >
            <div className="px-5 py-10 text-sm text-ink-subtle">Table / empty state lands here.</div>
          </ListPageShell>
          <div className="flex flex-wrap gap-2">
            <Badge variant="neutral">Neutral</Badge>
            <Badge variant="brand">Brand</Badge>
            <Badge variant="success">Success</Badge>
            <Badge variant="warning">Warning</Badge>
            <Badge variant="destructive">Failed</Badge>
            <Badge variant="info">Info</Badge>
          </div>
        </Panel>
      )}

      {tab === 'fields' && (
        <Panel className="space-y-4 p-6 max-w-lg">
          <h2 className="text-card-title text-ink">Fields</h2>
          <Input label="Email" placeholder="you@company.com" />
          <Input label="Amount" dense placeholder="0.00" />
          <SearchInput value={search} onChange={setSearch} />
          <div className="flex items-center gap-6 pt-2">
            <Checkbox
              label="Agree"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <Switch checked={on} onCheckedChange={setOn} label="Enabled" />
          </div>
          <div>
            <Label>Native note</Label>
            <p className="mt-1 text-xs text-ink-subtle">
              Prefer kit Checkbox / Switch over raw inputs.
            </p>
          </div>
        </Panel>
      )}

      {tab === 'feedback' && (
        <div className="space-y-4">
          <Alert variant="info">Informational banner using Mercury soft indigo.</Alert>
          <Alert variant="success">Success confirmation.</Alert>
          <Alert variant="warning">Warning state.</Alert>
          <Alert variant="destructive">Destructive / error state.</Alert>
          <SummaryStrip
            items={[
              { label: 'Open', value: '12' },
              { label: 'In progress', value: '4' },
              { label: 'Done', value: '28' },
            ]}
          />
          <KpiCardGrid>
            <KpiCard label="Revenue" value="$128,400" tone="success" />
            <KpiCard label="Open orders" value="42" />
            <KpiCard label="At risk" value="3" tone="warning" />
          </KpiCardGrid>
        </div>
      )}
    </div>
  )
}
