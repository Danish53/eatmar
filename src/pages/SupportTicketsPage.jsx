import { useEffect, useState } from 'react'
import { Eye, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import DataTable from '../components/DataTable.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { billingUrl } from '../features/billing/commercialModel.js'
import { invoiceDetailsPath } from '../features/invoices/invoiceMonitoring.js'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { auditDay, auditTime, auditTransition } from '../features/users/auditModel.js'
import { readManagedAccount, userRequest } from '../features/users/api.js'
import { demoUsers } from '../features/users/previewPeople.js'
import { loadPlatformPolicy, usePlatformPolicy } from '../features/users/platformPolicy.js'
import { platformDefaults } from '../features/users/platformSettingsModel.js'
import { useUserData } from '../features/users/useUserData.js'
import { readSupportPreview, saveSupportPreview, supportCategories, supportPath, supportPriorities, supportStatuses, ticketActionOptions, ticketSla } from '../features/supportTickets.js'
import '../styles/tenantDirectory.css'
import '../styles/superAdminTenants.css'
import '../styles/supportTickets.css'

const previewActor = { id: 'preview-admin', name: 'Preview Super Admin', role: 'Super Admin' }
const initialFilters = { q: '', tenantId: '', category: '', priority: '', status: '', assigneeId: '', from: '', to: '' }
const dash = '—'
const column = (id, label, render) => ({ id, label, render })
const date = value => auditTime(Number.isFinite(value) ? new Date(value).toISOString() : value)
const tenantPath = id => '/super-admin/tenants/' + encodeURIComponent(id)
const plainOptions = values => values.map(value => [value, value])

function Select({ label, name, options, value, onChange, placeholder, required }) {
  return <label>{label}<select name={name} value={value} onChange={onChange} required={required}>
    {placeholder && <option value="">{placeholder}</option>}
    {options.map(([id, text]) => <option value={id} key={id}>{text}</option>)}
  </select></label>
}

function LinkedInvoice({ ticket }) {
  const invoice = ticket.invoice
  if (!invoice) return null
  const to = invoice.kind === 'billing' ? billingUrl('billing-invoices', invoice.id)
    : invoiceDetailsPath({ ...invoice, tenantId: ticket.tenantId }, 'fta')
  return <Link to={to}>{invoice.number}</Link>
}

function TicketDrawer({ ticket, sla, highHours, tenantName, options, supportUsers, history, busy, error, close, mutate }) {
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('reply')
  const [action, setAction] = useState('')
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const labels = [
    ['assignSelf', 'Assign to me'], ['assign', ticket.assigneeId ? 'Reassign' : 'Assign'],
    ['priority', 'Change Priority'], ['next', 'Change Status'],
    ['resolve', 'Resolve'], ['close', 'Close'], ['reopen', 'Reopen'],
  ]
  const needsReason = ['priority', 'next', 'resolve', 'close', 'reopen'].includes(action) || action === 'assign' && ticket.assigneeId
  const choices = action === 'assign' ? supportUsers.filter(user => user.id !== ticket.assigneeId).map(user => [user.id, user.name])
    : action === 'priority' ? plainOptions(supportPriorities.filter(priority => priority !== ticket.priority)) : []
  const historyRows = [...history].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  function begin(next) {
    if (next === 'assignSelf') { mutate({ action: next }); return }
    setAction(next)
    setValue('')
    setReason('')
  }
  async function sendMessage() {
    if (!message.trim()) return
    if (await mutate({ action: messageType, text: message.trim() })) setMessage('')
  }
  async function applyAction() {
    if (!options[action] || (needsReason && !reason.trim()) || (choices.length && !value)) return
    if (await mutate({ action, value, reason: reason.trim() })) setAction('')
  }
  return <UserDialog title={ticket.id + ' · ' + ticket.subject} showClose hideCancel hideSubmit busy={busy} error={error}
    className="tenant-editor-dialog support-drawer" close={close} submit={event => event.preventDefault()}>
    <div className="support-pills"><TenantPill value={ticket.status} /><TenantPill value={ticket.priority} />{sla.overdue && <TenantPill value="Overdue" />}</div>
    <dl className="tenant-facts support-facts">
      <div><dt>Tenant</dt><dd><Link to={tenantPath(ticket.tenantId)}>{tenantName}</Link></dd></div>
      <div><dt>Created</dt><dd>{date(ticket.createdAt)} · {ticket.createdBy?.name ?? 'Not recorded'}</dd></div>
      <div><dt>SLA Due</dt><dd>{date(sla.due)}{sla.countdown && <small>{sla.countdown}</small>}{ticket.priority === 'High' && <small>First response target · {highHours} business {highHours === 1 ? 'hour' : 'hours'}</small>}</dd></div>
      <div><dt>Assigned To</dt><dd>{ticket.assigneeName ?? 'Unassigned'}</dd></div>
    </dl>
    <section className="support-detail-section">
      <h3>Linked records</h3>
      <div className="support-links">
        <Link to={tenantPath(ticket.tenantId)}>{tenantName}</Link>
        <LinkedInvoice ticket={ticket} />
        {ticket.user?.id && <Link to={'/operations/users/' + encodeURIComponent(ticket.user.id) + '?' + new URLSearchParams({ tenant: ticket.tenantId })}>{ticket.user.name}</Link>}
      </div>
      {ticket.context && <p className="tenant-muted">{ticket.context}</p>}
    </section>
    <section className="support-detail-section">
      <h3>Conversation</h3>
      {!(ticket.messages ?? []).length && <p className="tenant-muted">No records yet</p>}
      <ol className="support-messages">
        {[...(ticket.messages ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map(entry => <li key={entry.id} className={entry.type === 'note' ? 'support-internal-note' : undefined}>
          <div><strong>{entry.author?.name}</strong> <span className="tenant-muted">· {entry.author?.role}</span><small className="tenant-muted">{date(entry.at)}</small></div>
          {entry.type === 'note' && <strong>Internal note — tenant cannot see this.</strong>}
          <p>{entry.text}</p>
        </li>)}
      </ol>
      {options.reply && <div className="support-composer">
        {options.note && <Select label="Message type" value={messageType} onChange={event => setMessageType(event.target.value)} options={[[ 'reply', 'Reply to tenant' ], ['note', 'Internal note']]} />}
        <label>{messageType === 'note' ? 'Internal note — tenant cannot see this.' : 'Reply'}<textarea value={message} onChange={event => setMessage(event.target.value)} maxLength={4000} rows={3} /></label>
        <button className="tenant-primary" type="button" disabled={!message.trim() || busy} onClick={sendMessage}>{messageType === 'note' ? 'Add internal note' : 'Send'}</button>
      </div>}
    </section>
    {labels.some(([id]) => options[id]) && <section className="support-detail-section">
      <h3>Actions</h3>
      <div className="tenant-actions support-action-bar">
        {labels.map(([id, label]) => (options[id] || id === 'resolve') && <button key={id} className="tenant-secondary" type="button"
          aria-pressed={action === id} disabled={busy || !options[id] || id === 'assign' && !supportUsers.some(user => user.id !== ticket.assigneeId)}
          onClick={() => begin(id)}>{id === 'next' ? label + ' · ' + options.next : label}</button>)}
      </div>
      {options.assign && !supportUsers.some(user => user.id !== ticket.assigneeId) && <p className="tenant-muted">No eligible Support users are available to assign.</p>}
      {options.resolve && action !== 'resolve' && <p className="tenant-muted">Resolution requires a note.</p>}
      {action && <div className="support-composer">
        {choices.length > 0 && <Select label={action === 'assign' ? 'Support user' : 'New priority'} value={value} onChange={event => setValue(event.target.value)} options={choices} placeholder="Select" />}
        {needsReason && <label>{['resolve', 'close'].includes(action) ? 'Resolution note' : 'Reason'}<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={3} /></label>}
        <div className="tenant-actions"><button type="button" className="tenant-primary" disabled={busy || needsReason && !reason.trim() || choices.length > 0 && !value} onClick={applyAction}>
          {action === 'next' ? 'Confirm status change' : action === 'resolve' ? 'Confirm resolution' : action === 'close' ? 'Confirm close' : 'Confirm'}
        </button><button type="button" className="tenant-secondary" onClick={() => setAction('')}>Cancel</button></div>
      </div>}
    </section>}
    <section className="support-detail-section">
      <h3>History</h3>
      <DataTable label="Ticket history" className="tenant-table" rows={historyRows} emptyMessage="No records yet" columns={[
        column('at', 'Time', row => date(row.at)), column('actor', 'Actor'), column('action', 'Event'),
        column('change', 'Change', row => <>{auditTransition(row)}{row.reason && <small>{row.reason}</small>}</>),
      ]} />
    </section>
  </UserDialog>
}

export default function SupportTicketsPage() {
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const actor = preview ? previewActor : account
  const policy = usePlatformPolicy()
  const highHours = policy?.invoicing?.highPriorityHours ?? platformDefaults.invoicing.highPriorityHours
  const localTenants = useLocalTenants()
  const [demo, setDemo] = useState(readSupportPreview)
  const [filters, setFilters] = useState(initialFilters)
  const [revision, refresh] = useState(0)
  const [params, setParams] = useSearchParams()
  const [selectedTicket, pick] = useState(null)
  const linkedTicket = params.get('ticket')
  const picked = selectedTicket ?? linkedTicket
  function closeTicket() {
    pick(null)
    if (linkedTicket) {
      const next = new URLSearchParams(params)
      next.delete('ticket')
      setParams(next, { replace: true })
    }
  }
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!preview) loadPlatformPolicy().catch(() => {})
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [preview])
  const directory = useUserData(preview || !actor || actor.tenantId ? null : supportPath, revision, supportPath)
  const detail = useUserData(!preview && picked && actor && !actor.tenantId ? supportPath + '/' + encodeURIComponent(picked) : null, revision, picked)
  const tenants = preview ? localTenants : directory.data?.tenants ?? []
  const supportUsers = preview ? demoUsers().filter(user => user.role === 'Support' && user.status === 'Active' && user.mfa === 'On' && !user.tenantId) : directory.data?.supportUsers ?? []
  const tenantName = row => row.tenantName ?? tenants.find(tenant => tenant.id === row.tenantId)?.name ?? row.tenantId
  const today = auditDay(now)
  const term = filters.q.trim().toLowerCase()
  const rows = (preview ? demo.rows : directory.data?.rows ?? []).map(row => ({ ...row, name: tenantName(row), sla: ticketSla(row, highHours, now) }))
    .filter(row => {
      const created = Number.isFinite(Date.parse(row.createdAt)) ? auditDay(Date.parse(row.createdAt)) : ''
      return (!term || [row.id, row.subject, row.name].some(value => value?.toLowerCase().includes(term)))
        && ['tenantId', 'category', 'priority', 'status'].every(key => !filters[key] || row[key] === filters[key])
        && (!filters.assigneeId || filters.assigneeId === 'unassigned' && !row.assigneeId || row.assigneeId === filters.assigneeId)
        && (!filters.from || created >= filters.from) && (!filters.to || created && created <= filters.to)
    })
  const ticket = preview ? demo.rows.find(row => row.id === picked) : detail.data?.ticket
  const availableActions = ticket && actor ? ticketActionOptions(ticket, actor) : {}
  const options = preview ? availableActions : Object.fromEntries(Object.entries(availableActions).map(([key, value]) => [key, detail.data?.capabilities?.[key] === true ? value : false]))
  const canCreate = ['Super Admin', 'Support'].includes(actor?.role) && (preview || directory.data?.capabilities?.create === true)
  const counts = [
    ['Open tickets', rows.filter(row => !['Resolved', 'Closed'].includes(row.status)).length],
    ['High priority open', rows.filter(row => !['Resolved', 'Closed'].includes(row.status) && row.priority === 'High').length],
    ['Overdue', rows.filter(row => row.sla.overdue).length],
    ['Resolved today', rows.filter(row => Number.isFinite(Date.parse(row.resolvedAt)) && auditDay(Date.parse(row.resolvedAt)) === today).length],
  ]

  function open(id) { setFailure(''); pick(id) }
  const update = (key, value) => setFilters(current => ({ ...current, [key]: value }))
  async function mutate(mutation) {
    if (busy || !actor || actor.tenantId) return false
    setBusy(true)
    setFailure('')
    try {
      const data = { id: picked, tenantName: ticket && tenantName(ticket), ...mutation }
      if (preview) setDemo(saveSupportPreview(actor, data, supportUsers))
      else await userRequest(mutation.action === 'create' ? supportPath : supportPath + '/' + encodeURIComponent(picked), { data })
      setNow(Date.now())
      refresh(value => value + 1)
      if (mutation.action === 'create') setCreating(false)
      return true
    } catch (problem) {
      setFailure(problem.message)
      return false
    } finally { setBusy(false) }
  }
  function create(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    const tenant = tenants.find(row => row.id === values.tenantId)
    if (canCreate && tenant) mutate({ ...values, tenantName: tenant.name, action: 'create' })
  }
  if (!actor || actor.tenantId) return <PageState type="error" message="Support workspace access is restricted." />

  const filter = (label, key, options, placeholder = 'All') => <Select label={label} options={options} placeholder={placeholder} value={filters[key]} onChange={event => update(key, event.target.value)} />
  return <div className="tenants-view tenant-directory super-tenants support-view">
    <PageHeader title="Support & Tickets" actions={canCreate && <button type="button" className="tenant-primary" onClick={() => { setFailure(''); setCreating(true) }}><Plus size={15} aria-hidden="true" /> Create Ticket</button>} />
    <section aria-label="Ticket summary" className="support-summary">
      <dl className="phase-tenant-kpis four-column-kpis">{counts.map(([label, count]) => <div className="panel" key={label}><dt>{label}</dt><dd>{preview || directory.data ? count : dash}</dd></div>)}</dl>
      <p className="tenant-muted">Response times below are our own service promise, not an MoF rule.</p>
    </section>
    <section className="panel tenant-list-panel">
      <div className="phase-tenant-toolbar">
        <AccessSearch label="Search ticket ID, subject or tenant" value={filters.q} change={value => update('q', value)} />
      </div>
      <div className="tenant-filters phase-tenant-filters support-filters">
        {filter('Tenant', 'tenantId', tenants.map(row => [row.id, row.name]), 'All Tenants')}
        {filter('Category', 'category', plainOptions(supportCategories))}
        {filter('Priority', 'priority', plainOptions(supportPriorities))}
        {filter('Status', 'status', plainOptions(supportStatuses))}
        {filter('Assigned To', 'assigneeId', [['unassigned', 'Unassigned'], ...supportUsers.map(row => [row.id, row.name])])}
        <label>Created from<input type="date" value={filters.from} max={filters.to || undefined} onChange={event => update('from', event.target.value)} /></label>
        <label>Created to<input type="date" value={filters.to} min={filters.from || undefined} onChange={event => update('to', event.target.value)} /></label>
      </div>
      {directory.error ? <PageState type="error" message="Ticket data is unavailable." retry={() => refresh(value => value + 1)} />
        : !preview && !directory.data ? <PageState type="loading" message="Loading tickets…" />
          : <DataTable label="Tickets" className="tenant-table phase-tenant-table support-table" rows={rows} emptyMessage="No records yet" columns={[
            column('id', 'Ticket ID'), column('subject', 'Subject'), column('name', 'Tenant'), column('category', 'Category'),
            column('priority', 'Priority', row => <TenantPill value={row.priority} />), column('status', 'Status', row => <TenantPill value={row.status} />),
            column('assignee', 'Assigned To', row => row.assigneeName ?? 'Unassigned'),
            column('sla', 'SLA Due', row => <>{date(row.sla.due)}{row.sla.overdue && <TenantPill value="Overdue" />}{row.status === 'Waiting on Tenant' && !row.firstResponseAt && <small>Paused</small>}</>),
            column('createdAt', 'Created', row => date(row.createdAt)),
            column('actions', 'Actions', row => <button type="button" className="tenant-row-action" aria-label={'View ' + row.id} onClick={() => open(row.id)}><Eye size={15} aria-hidden="true" /></button>),
          ]} />}
    </section>
    {picked && (ticket ? <TicketDrawer key={picked} {...{ ticket, options, supportUsers, busy }} tenantName={tenantName(ticket)} highHours={highHours} sla={ticketSla(ticket, highHours, now)}
      history={preview ? demo.history.filter(row => row.resourceId === ticket.id) : detail.data?.history ?? []}
      error={failure} close={closeTicket} mutate={mutate} />
      : <UserDialog title={picked} showClose hideCancel hideSubmit close={closeTicket} submit={event => event.preventDefault()}>
        <PageState type={detail.error ? 'error' : 'loading'} message={detail.error ? 'Ticket details are unavailable.' : 'Loading ticket…'} />
      </UserDialog>)}
    {creating && <UserDialog title="Create Ticket" label="Create Ticket" showClose busy={busy} error={failure} close={() => setCreating(false)} submit={create}>
      <div className="support-create-grid">
        <label>Subject<input name="subject" required maxLength={160} /></label>
        <Select label="Tenant" name="tenantId" options={tenants.map(row => [row.id, row.name])} placeholder="Select tenant" required />
        <Select label="Category" name="category" options={plainOptions(supportCategories)} placeholder="Select category" required />
        <Select label="Priority" name="priority" options={plainOptions(supportPriorities)} placeholder="Select priority" required />
      </div>
      <label>Description<textarea name="text" rows={4} required maxLength={4000} /></label>
    </UserDialog>}
  </div>
}

