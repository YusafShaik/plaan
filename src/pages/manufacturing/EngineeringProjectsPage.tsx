import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { NativeSelect } from '../../components/ui/NativeSelect'
import { PageHeader } from '../../components/ui/PageHeader'
import { Select, type SelectOption } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import { isModuleAccessible } from '../../lib/moduleAccess'
import { etoProjectService, type EngineeringProject, type ProjectDocumentType, type ProjectStatus, type WbsStatus } from '../../services/etoProjectService'
import { financeService } from '../../services/financeService'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
import { procurementService } from '../../services/procurementService'
import { salesService } from '../../services/salesService'

const projectStatuses: ProjectStatus[] = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED']
const taskStatuses: WbsStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED']
const documentTypes = {
  SALES_ORDER: { label: 'Sales order', module: 'SALES' },
  PURCHASE_ORDER: { label: 'Purchase order', module: 'PROCUREMENT' },
  PRODUCTION_ORDER: { label: 'Production order', module: 'MANUFACTURING' },
  EXPENSE: { label: 'Expense', module: 'FINANCE' },
} as const

function statusLabel(status: string) {
  const label = status.toLowerCase().replaceAll('_', ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}

function optional(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim() || undefined
}

function optionalNumber(data: FormData, key: string) {
  const value = optional(data, key)
  return value === undefined ? undefined : Number(value)
}

async function findCustomers(search: string) {
  const { content } = await masterDataService.getCustomers({ search, size: 30 })
  return content.map(customer => ({ value: customer.id, label: customer.name, meta: customer.customerCode }))
}

async function findDocuments(type: ProjectDocumentType, customerId: number, search: string) {
  const params = { search, size: 30 }
  switch (type) {
    case 'SALES_ORDER':
      return (await salesService.getSalesOrders({ ...params, customerId })).content.map(order =>
        ({ value: order.id, label: order.orderNumber, meta: order.customerName }))
    case 'PURCHASE_ORDER':
      return (await procurementService.getPurchaseOrders(params)).content.map(order =>
        ({ value: order.id, label: order.poNumber, meta: order.supplierName }))
    case 'PRODUCTION_ORDER':
      return (await manufacturingService.getProductionOrders(params)).content.map(order =>
        ({ value: order.id, label: order.orderNumber, meta: order.productName }))
    case 'EXPENSE':
      return (await financeService.getExpenses(params)).content.map(expense =>
        ({ value: expense.id, label: expense.expenseNumber, meta: expense.description }))
  }
}

function RecordSearch({ label, value, onChange, load }: {
  label: string
  value: string
  onChange: (value: string) => void
  load: (search: string) => Promise<SelectOption[]>
}) {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<SelectOption[]>([])
  const [pending, setPending] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      load(search).then(options => {
        if (current) setResults(options)
      }).catch(error => {
        if (current) setError(message(error))
      }).finally(() => {
        if (current) setPending(false)
      })
    }, 250)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [load, search])

  return (
    <div className="space-y-2">
      <Input label={`Search ${label.toLowerCase()}`} value={search} onChange={event => {
        setSearch(event.target.value)
        setPending(true)
        setError('')
        onChange('')
      }} />
      <Select label={label} value={value} options={results} onChange={onChange} error={error}
        disabled={pending || !!error} placeholder={pending ? 'Loading…' : results.length ? 'Select a record' : 'No matches'} />
    </div>
  )
}

function ProjectForm({ title, action, onClose, onSubmit, children }: {
  title: string
  action: string
  onClose: () => void
  onSubmit: (data: FormData) => Promise<void>
  children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await onSubmit(data)
      onClose()
    } catch (error) {
      setError(message(error))
    } finally {
      setBusy(false)
    }
  }
  function close() {
    if (!busy) onClose()
  }
  return (
    <Modal isOpen onClose={close}>
      <ModalHeader title={title} onClose={close} />
      <form onSubmit={submit}>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto px-6 py-4">
          {error && <Alert variant="destructive">{error}</Alert>}
          {children}
        </div>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : action}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

function NewProject({ currency, close, onCreate }: {
  currency: string | undefined
  close: () => void
  onCreate: (project: EngineeringProject) => void
}) {
  const [customerId, setCustomerId] = useState('')
  return (
    <ProjectForm title="New engineering project" action="Create project" onClose={close} onSubmit={async data => {
      if (!customerId) throw new Error('Select a customer.')
      const project = await etoProjectService.create({
        projectName: String(data.get('name')).trim(),
        projectCode: optional(data, 'code'),
        customerId: Number(customerId),
        contractValue: Number(data.get('contract')),
        startDate: optional(data, 'start'),
        targetEndDate: optional(data, 'end'),
        managerName: optional(data, 'manager'),
        notes: optional(data, 'notes'),
      })
      onCreate(project)
    }}>
      <Input label="Project name" name="name" required maxLength={200} />
      <Input label="Project code" name="code" maxLength={50} placeholder="Generated if blank" />
      <RecordSearch label="Customer" value={customerId} onChange={setCustomerId} load={findCustomers} />
      <Input label={currency ? `Contract value (${currency})` : 'Contract value'} name="contract" type="number" min="0" step="0.01" required />
      <div className="grid grid-cols-2 gap-3">
        <DateField label="Start date" name="start" />
        <DateField label="Target end date" name="end" />
      </div>
      <Input label="Project manager" name="manager" maxLength={150} />
      <Input label="Notes" name="notes" maxLength={1000} />
    </ProjectForm>
  )
}

function ProjectDetail({ initial, currency, onBack }: {
  initial: EngineeringProject
  currency?: string
  onBack: () => void
}) {
  const [project, setProject] = useState(initial)
  const [form, setForm] = useState<'task' | 'milestone' | 'document' | null>(null)
  const [busy, setBusy] = useState(false)
  const [orderType, setOrderType] = useState<ProjectDocumentType>('PRODUCTION_ORDER')
  const [orderId, setOrderId] = useState('')
  const { user, orgConfig } = useAuth()
  const money = (value: number) => formatMoney(value, currency)
  const allowFinance = isModuleAccessible(user, orgConfig, 'FINANCE')
  const loadDocuments = useCallback((query: string) =>
    findDocuments(orderType, initial.customerId, query), [initial.customerId, orderType])
  const closeForm = () => setForm(null)
  const change = async (request: () => Promise<EngineeringProject>) => {
    setBusy(true)
    try {
      setProject(await request())
    } catch (error) {
      toast.error(message(error))
    } finally {
      setBusy(false)
    }
  }
  function taskOptions(emptyLabel: string) {
    return (
      <>
        <option value="">{emptyLabel}</option>
        {project.wbsTasks.map(task => <option key={task.id} value={task.id}>{task.wbsCode} · {task.title}</option>)}
      </>
    )
  }
  async function bill(id: number) {
    if (!await confirmAction({
      title: 'Complete and bill this milestone?',
      description: 'Mandren will create and post a GST sales invoice for the customer.',
      confirmLabel: 'Post invoice',
    })) return
    let invoiceNumber = ''
    await change(async () => {
      const invoice = await etoProjectService.billMilestone(project.id, id)
      invoiceNumber = invoice.invoiceNumber
      return etoProjectService.get(project.id)
    })
    if (invoiceNumber) toast.success(`Posted invoice ${invoiceNumber}`)
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={onBack}><ArrowLeft size={14} /> Engineering projects</Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void change(() => etoProjectService.get(project.id))}>Refresh totals</Button>
      </div>
      <PageHeader title={project.projectName} description={`${project.projectCode} · ${project.customerName}`}
        actions={<NativeSelect aria-label="Project status" value={project.status} disabled={busy}
          onChange={event => { const status = event.target.value as ProjectStatus; void change(() => etoProjectService.setStatus(project.id, status)) }}>
          {projectStatuses.map(status => <option key={status} value={status}>{statusLabel(status)}</option>)}
        </NativeSelect>} />
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-subtle">
        <span>Contract {money(project.contractValue)}</span>
        <span>Started {formatShortDate(project.startDate)}</span>
        {project.targetEndDate && <span>Target {formatShortDate(project.targetEndDate)}</span>}
        {project.managerName && <span>Manager {project.managerName}</span>}
      </div>
      {project.notes && <p className="text-sm text-ink-subtle">{project.notes}</p>}
      <SummaryStrip items={[
        { label: 'WBS budget', value: money(project.totalBudgetCost) },
        { label: 'Actual costs', value: money(project.actualMoCost + project.actualExpenseCost), info: 'Job costs and posted project expenses.' },
        { label: 'Open PO spend', value: money(project.committedPoSpend), info: 'Unreceived quantities on issued purchase orders, before GST.' },
        { label: 'Projected margin', value: project.contractValue > 0 ? `${project.projectedMarginPercent}%` : '—', info: 'Contract value less the higher of the WBS budget or actual costs plus open PO spend.' },
      ]} />
      <ListPageShell title="Work breakdown structure"
        actions={<Button size="sm" variant="secondary" onClick={() => setForm('task')}><Plus size={14} /> Add task</Button>}>
        <Table variant="list" bare>
          <THead><TR><TH>Task</TH><TH>Budget</TH><TH>Actual</TH><TH>Open PO spend</TH><TH>Status</TH></TR></THead>
          <TBody>{project.wbsTasks.length ? project.wbsTasks.map(task => (
            <TR key={task.id}>
              <TD><div style={{ paddingInlineStart: Math.min(task.depth, 8) * 16 }}>
                <span className="mr-2 text-ink-subtle">{task.wbsCode}</span>{task.title}
              </div></TD>
              <TD>{money(task.rolledUpBudgetCost)}</TD><TD>{money(task.actualCost)}</TD><TD>{money(task.committedCost)}</TD>
              <TD><NativeSelect dense aria-label={`Status for ${task.title}`} value={task.status} disabled={busy}
                onChange={event => { const status = event.target.value as WbsStatus; void change(() => etoProjectService.setTaskStatus(project.id, task.id, status)) }}>
                {taskStatuses.map(status => <option key={status} value={status}>{statusLabel(status)}</option>)}
              </NativeSelect></TD>
            </TR>
          )) : <TR><TD colSpan={5}>No WBS tasks yet.</TD></TR>}</TBody>
        </Table>
      </ListPageShell>
      <ListPageShell title="Milestone billing" description={`${money(project.billedToDate)} billed before GST`}
        actions={allowFinance && <Button size="sm" variant="secondary" onClick={() => setForm('milestone')}><Plus size={14} /> Add milestone</Button>}>
        <Table variant="list" bare>
          <THead><TR><TH>Milestone</TH><TH>WBS</TH><TH>Due</TH><TH>Amount</TH><TH>Invoice</TH></TR></THead>
          <TBody>{project.milestones.length ? project.milestones.map(milestone => (
            <TR key={milestone.id}>
              <TD>{milestone.title}</TD><TD>{milestone.wbsCode ?? '—'}</TD>
              <TD>{milestone.dueDate ? formatShortDate(milestone.dueDate) : '—'}</TD>
              <TD>{money(milestone.billingAmount)}</TD>
              <TD>{milestone.salesInvoiceNumber
                ? <Badge variant="success">{milestone.salesInvoiceNumber}</Badge>
                : allowFinance && project.status !== 'CANCELLED'
                  ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void bill(milestone.id)}>Complete and bill</Button>
                  : statusLabel(milestone.status)}</TD>
            </TR>
          )) : <TR><TD colSpan={5}>No billing milestones yet.</TD></TR>}</TBody>
        </Table>
      </ListPageShell>
      <ListPageShell title="Linked documents"
        actions={<Button size="sm" variant="secondary" onClick={() => { setOrderId(''); setForm('document') }}><Plus size={14} /> Link document</Button>}>
        <Table variant="list" bare>
          <THead><TR><TH>Document</TH><TH>Type</TH><TH>Partner or item</TH><TH>WBS</TH><TH>Status</TH><TH>Amount</TH></TR></THead>
          <TBody>{project.linkedOrders.length ? project.linkedOrders.map(document => (
            <TR key={`${document.orderType}-${document.orderId}`}>
              <TD>{document.orderNumber}</TD>
              <TD>{document.orderType === 'SALES_INVOICE' ? 'Sales invoice' : documentTypes[document.orderType].label}</TD>
              <TD>{document.partnerOrProduct ?? '—'}</TD><TD>{document.wbsCode ?? '—'}</TD>
              <TD>{statusLabel(document.status)}</TD><TD>{money(document.amountOrCost)}</TD>
            </TR>
          )) : <TR><TD colSpan={6}>No documents linked yet.</TD></TR>}</TBody>
        </Table>
      </ListPageShell>

      {form === 'task' && <ProjectForm title="Add WBS task" action="Add task" onClose={closeForm} onSubmit={async data => {
        setProject(await etoProjectService.addTask(project.id, {
          wbsCode: String(data.get('code')).trim(), title: String(data.get('title')).trim(),
          parentTaskId: optionalNumber(data, 'task'), budgetedCost: optionalNumber(data, 'budget') ?? 0,
          plannedStartDate: optional(data, 'start'), plannedEndDate: optional(data, 'end'),
        }))
      }}>
        <Input label="WBS code" name="code" required maxLength={40} />
        <Input label="Task title" name="title" required maxLength={200} />
        <NativeSelect label="Parent task" name="task">{taskOptions('Top-level task')}</NativeSelect>
        <Input label="Budget" name="budget" type="number" min="0" step="0.01" />
        <div className="grid grid-cols-2 gap-3">
          <DateField label="Planned start" name="start" />
          <DateField label="Planned end" name="end" />
        </div>
      </ProjectForm>}
      {form === 'milestone' && <ProjectForm title="Add billing milestone" action="Add milestone" onClose={closeForm} onSubmit={async data => {
        setProject(await etoProjectService.addMilestone(project.id, {
          title: String(data.get('title')).trim(), wbsTaskId: optionalNumber(data, 'task'),
          billingPercent: optionalNumber(data, 'percentage'), billingAmount: optionalNumber(data, 'amount'),
          gstPercent: optionalNumber(data, 'gst'), sacCode: optional(data, 'sac'), dueDate: optional(data, 'due'),
        }))
      }}>
        <Input label="Milestone title" name="title" required maxLength={200} />
        <NativeSelect label="WBS task" name="task">{taskOptions('Project level')}</NativeSelect>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Contract percentage" name="percentage" type="number" min="0" max="100" step="0.01" />
          <Input label="Billing amount" name="amount" type="number" min="0.01" step="0.01" hint="Leave blank to use the contract percentage." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="GST percentage" name="gst" type="number" min="0" max="100" step="0.01" hint="Uses the workspace rate if blank." />
          <Input label="SAC code" name="sac" maxLength={20} placeholder="998314" />
        </div>
        <DateField label="Due date" name="due" />
      </ProjectForm>}
      {form === 'document' && <ProjectForm title="Link document" action="Link document" onClose={closeForm} onSubmit={async data => {
        if (!orderId) throw new Error('Select a document.')
        setProject(await etoProjectService.link(project.id, orderType, Number(orderId), optionalNumber(data, 'task')))
      }}>
        <NativeSelect label="Document type" value={orderType} onChange={event => {
          setOrderType(event.target.value as ProjectDocumentType)
          setOrderId('')
        }}>
          {Object.entries(documentTypes).filter(([, entry]) => isModuleAccessible(user, orgConfig, entry.module))
            .map(([type, entry]) => <option key={type} value={type}>{entry.label}</option>)}
        </NativeSelect>
        <RecordSearch key={orderType} label="Document" value={orderId} onChange={setOrderId} load={loadDocuments} />
        <NativeSelect label="WBS task" name="task">{taskOptions('Project level')}</NativeSelect>
      </ProjectForm>}
    </div>
  )
}

export function EngineeringProjectsPage() {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency
  const [projects, setProjects] = useState<EngineeringProject[]>([])
  const [current, setCurrent] = useState<EngineeringProject | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let alive = true
    etoProjectService.list().then(results => {
      if (alive) setProjects(results)
    }).catch(error => {
      if (alive) setError(message(error))
    }).finally(() => {
      if (alive) setBusy(false)
    })
    return () => { alive = false }
  }, [reload])

  async function open(id: number) {
    setBusy(true)
    setError('')
    try {
      setCurrent(await etoProjectService.get(id))
    } catch (error) {
      setError(message(error))
    } finally {
      setBusy(false)
    }
  }

  function refresh() {
    setError('')
    setBusy(true)
    setReload(previous => previous + 1)
  }

  if (current) return <ProjectDetail key={current.id} initial={current} currency={currency} onBack={() => {
    setCurrent(null)
    refresh()
  }} />
  return (
    <ListPageShell title="Engineering projects"
      actions={<Button size="sm" onClick={() => setCreating(true)}><Plus size={14} /> New project</Button>}>
      {error && <div className="mb-4 space-y-2"><Alert variant="destructive">{error}</Alert>
        <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button></div>}
      <Table variant="list" bare>
        <THead><TR><TH>Project</TH><TH>Customer</TH><TH>Contract value</TH><TH>WBS budget</TH><TH>Projected margin</TH><TH>Status</TH></TR></THead>
        <TBody>{busy || !projects.length
          ? <TR><TD colSpan={6}>{busy ? 'Loading projects…' : 'No engineering projects yet.'}</TD></TR>
          : projects.map(project => <TR key={project.id}>
            <TD><button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => void open(project.id)}>
              {project.projectName}</button><div className="text-xs text-ink-subtle">{project.projectCode}</div></TD>
            <TD>{project.customerName}</TD><TD>{formatMoney(project.contractValue, currency)}</TD>
            <TD>{formatMoney(project.totalBudgetCost, currency)}</TD>
            <TD>{project.contractValue > 0 ? `${project.projectedMarginPercent}%` : '—'}</TD>
            <TD><Badge variant={project.status === 'ACTIVE' ? 'success' : 'neutral'}>{statusLabel(project.status)}</Badge></TD>
          </TR>)}</TBody>
      </Table>
      {creating && <NewProject currency={currency} close={() => setCreating(false)} onCreate={setCurrent} />}
    </ListPageShell>
  )
}
