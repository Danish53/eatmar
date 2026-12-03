import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, Eye, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/FoundationUI.jsx'
import DataTable from '../components/DataTable.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { invoiceDetailsPath } from '../features/invoices/invoiceMonitoring.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { invoicePipeline, previewAlerts, useMonitoring, healthStatus } from '../features/monitoring.js'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { demoAuditRows, recordDemoChange } from '../features/users/demoAudit.js'
import { auditDay, auditTime } from '../features/users/auditModel.js'
import { userRequest } from '../features/users/api.js'
import '../styles/tenantDirectory.css'
import '../styles/superAdminTenants.css'
import '../styles/monitoring.css'

const empty = 'No records yet'
const day = 86_400_000
const eventPageSize = 20
const seenKey = 'asp-monitoring-first-seen'
const names = {
  'Invoice created': 'Invoice submitted',
  'Peppol delivery recorded': 'Peppol delivery confirmed',
  'FTA reporting rejected': 'FTA reporting failed',
}
const column = (id, label, render) => ({ id, label, render })
const time = column('at', 'Time', row => auditTime(row.at))
const pill = (id, label) => column(id, label, row => <TenantPill value={row[id]} />)
const eventService = row => row.sourceEvent?.startsWith('FTA') ? 'FTA'
  : row.sourceEvent?.startsWith('Peppol') || row.sourceEvent === 'Invoice received' ? 'Peppol' : 'Platform'
const auditLink = row => '/operations/audit-logs?' + new URLSearchParams({ event: row.id })
const invoiceKey = row => JSON.stringify([row.tenantId, row.direction, row.id])

function readFirstSeen() {
  try { return JSON.parse(sessionStorage.getItem(seenKey) ?? '{}') ?? {} } catch { return {} }
}

function Filter({ label, value, update, options }) {
  return <label>{label}<select value={value} onChange={event => update(event.target.value)}>
    {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>
}

export default function MonitoringPage() {
  const preview = isTenantPreview()
  const tenants = useLocalTenants()
  const retries = useReportingRetries()
  const [revision, refresh] = useState(0)
  const [selected, select] = useState(null)
  const [firstSeen, setFirstSeen] = useState(readFirstSeen)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [filters, setFilters] = useState({ q: '', service: '', result: '', range: '' })
  const { health, data, error } = useMonitoring(preview, revision)
  const invoices = preview ? previewInvoiceRows(tenants, null, null, retries) : data?.invoices ?? []
  const events = preview ? demoAuditRows(tenants, invoices) : data?.events ?? []
  const alerts = preview ? previewAlerts(invoices, events, health).map(row => ({ ...row, at: row.at ?? firstSeen[row.id] })) : data?.alerts ?? []
  const unseen = preview ? alerts.filter(row => !row.at).map(row => row.id).join(' ') : ''
  useEffect(() => {
    if (!unseen) return
    const observedAt = new Date().toISOString()
    const next = { ...readFirstSeen() }
    for (const id of unseen.split(' ')) next[id] ??= observedAt
    sessionStorage.setItem(seenKey, JSON.stringify(next))
    setFirstSeen(next)
  }, [unseen])
  const stages = invoicePipeline(invoices)
  const drops = stages.slice(1).map(([, rows], index) => stages[index][1].length - rows.length)
  const biggestDrop = Math.max(0, ...drops)
  const dropLabel = ['before validation', 'before FTA reporting', 'before FTA reporting', 'before FTA confirmation'][drops.indexOf(biggestDrop)]
  const openAlerts = alerts.filter(row => row.status === 'Open')
  const today = auditDay(Date.now())
  const from = filters.range ? auditDay(Date.parse(today + 'T00:00:00+04:00') - (Number(filters.range) - 1) * day) : ''
  const query = filters.q.trim().toLowerCase()
  const visibleEvents = events.map(row => ({
    ...row, event: [row.invoiceNumber, names[row.sourceEvent] ?? row.action].filter(Boolean).join(' '),
    service: row.service ?? eventService(row),
  })).filter(row => (!filters.service || row.service === filters.service) && (!filters.result || row.result === filters.result)
    && (!from || (Number.isFinite(Date.parse(row.at)) && auditDay(Date.parse(row.at)) >= from && auditDay(Date.parse(row.at)) <= today))
    && (!query || [row.event, row.tenant, row.service].some(value => value?.toLowerCase().includes(query))))
  const [pageIndex, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(visibleEvents.length / eventPageSize))
  const page = Math.min(pageIndex, pages)
  const update = key => value => { setFilters(previous => ({ ...previous, [key]: value })); setPage(1) }
  const alert = selected?.type === 'alert' ? alerts.find(row => row.id === selected.id) : null
  const service = selected?.type === 'health' ? health.find(row => row.id === selected.id) : null

  async function changeAlert(action) {
    if (busy || !alert || alert.status === 'Resolved' || (action === 'acknowledge' && alert.status !== 'Open')) return
    setBusy(true)
    setFailure('')
    try {
      if (preview) {
        const resolved = action === 'resolve'
        recordDemoChange({ id: crypto.randomUUID(), at: new Date().toISOString(), resourceId: alert.id,
          actor: 'Preview Super Admin', action: resolved ? 'Monitoring alert resolved' : 'Monitoring alert acknowledged',
          before: { Status: alert.status }, after: { Status: resolved ? 'Resolved' : 'Acknowledged' } }, 'System', alert.service)
      } else await userRequest('monitoring/alerts/' + encodeURIComponent(alert.id) + '/' + action, { data: {} })
      refresh(value => value + 1)
      select(null)
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }

  return <div className="tenants-view tenant-directory super-tenants monitoring-view">
    <PageHeader title="Monitoring" actions={!preview && <button type="button" className="tenant-primary" onClick={() => refresh(value => value + 1)}><RefreshCw size={15} aria-hidden="true" /> Refresh</button>} />
    <section className="monitoring-section">
      <h2>Platform Health</h2>
      {error && <p className="form-error" role="status">Monitoring data is unavailable.</p>}
      <div className="monitoring-health">
        {health.map(row => <button type="button" className="panel monitoring-health-card" key={row.id} onClick={() => select({ type: 'health', id: row.id })}>
          <span className="monitoring-card-heading"><strong>{row.name}</strong><ChevronRight size={16} aria-hidden="true" /></span>
          <TenantPill value={row.status} />
          {row.at && <small className="tenant-muted">Checked {auditTime(row.at)}</small>}
        </button>)}
      </div>
    </section>
    <section className="panel tenant-list-panel monitoring-section">
      <h2>Invoice Pipeline</h2>
      {(!preview && !data?.invoices) ? <p className="tenant-muted">{empty}</p> : <>
        <ol className="monitoring-pipeline">
          {stages.map(([name, rows], index) => <li key={name} className={biggestDrop && drops.indexOf(biggestDrop) + 1 === index ? 'monitoring-drop' : undefined}>
            <strong>{name}</strong><span>{rows.length}</span>
            {index < stages.length - 1 && <ArrowRight className="monitoring-step-arrow" size={14} aria-hidden="true" />}
            {rows.length > 0 && <details className="monitoring-stage-invoices"><summary aria-label={'Invoices at ' + name}>Invoices <ChevronDown size={14} aria-hidden="true" /></summary>
              <ul>{rows.map(row => <li key={invoiceKey(row)}><Link to={invoiceDetailsPath(row)}>{row.number}</Link></li>)}</ul>
            </details>}
          </li>)}
        </ol>
        {biggestDrop > 0 && <p className="form-error monitoring-bottleneck">{biggestDrop} {biggestDrop === 1 ? 'invoice' : 'invoices'} stuck {dropLabel}.</p>}
      </>}
      <p className="tenant-muted">An invoice is complete only on FTA confirmation. Delivered alone is not complete.</p>
    </section>
    <section className="panel tenant-list-panel monitoring-section">
      <h2>Alerts</h2>
      <ul className="monitoring-counts">
        <li>Open Critical <strong>{preview || data?.alerts ? openAlerts.filter(row => row.severity === 'Critical').length : '—'}</strong></li>
        <li>Open Warning <strong>{preview || data?.alerts ? openAlerts.filter(row => row.severity === 'Warning').length : '—'}</strong></li>
        <li>Resolved today <strong>{preview || data?.alerts ? alerts.filter(row => row.status === 'Resolved' && Number.isFinite(Date.parse(row.resolvedAt)) && auditDay(Date.parse(row.resolvedAt)) === today).length : '—'}</strong></li>
      </ul>
      {!openAlerts.length && alerts.length > 0 && <p className="tenant-muted">No open alerts.</p>}
      <DataTable label="Alerts" className="tenant-table phase-tenant-table monitoring-table monitoring-alert-table" rows={alerts}
        emptyMessage={!preview && !data?.alerts ? empty : 'No open alerts.'} columns={[time, pill('severity', 'Severity'), column('service', 'Service'),
          column('message', 'Message'), pill('status', 'Status'), column('actions', 'Actions', row =>
            <button type="button" className="tenant-row-action" title="View" aria-label={'View alert: ' + row.message} onClick={() => { setFailure(''); select({ type: 'alert', id: row.id }) }}><Eye size={15} aria-hidden="true" /></button>)]} />
    </section>
    <section className="panel tenant-list-panel monitoring-section">
      <h2>Recent Events</h2>
      <div className="tenant-filters phase-tenant-filters monitoring-event-filters">
        <AccessSearch label="Search events" value={filters.q} change={update('q')} />
        <Filter label="Service" value={filters.service} update={update('service')} options={[['', 'All'], ...['Peppol', 'FTA', 'Platform', 'Integrations'].map(name => [name, name])]} />
        <Filter label="Result" value={filters.result} update={update('result')} options={[['', 'All'], ...['Success', 'Failed', 'Pending'].map(name => [name, name])]} />
        <Filter label="Date" value={filters.range} update={update('range')} options={[['', 'All dates'], ['1', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days']]} />
      </div>
      <DataTable label="Recent Events" className="tenant-table phase-tenant-table monitoring-table" rows={visibleEvents.slice((page - 1) * eventPageSize, page * eventPageSize)}
        emptyMessage={empty} columns={[time, column('event', 'Event'), column('tenant', 'Tenant / Service', row => row.tenant ?? row.service), pill('result', 'Result'),
          column('actions', 'Actions', row => <Link className="tenant-row-action" title="View" aria-label={'View audit event: ' + row.event} to={auditLink(row)}><Eye size={15} aria-hidden="true" /></Link>)]} />
      {pages > 1 && <footer className="tenant-pagination"><span>{visibleEvents.length} records · Page {page} of {pages}</span><div>
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
      </div></footer>}
    </section>
    {service && <UserDialog title={service.name} label="Close" hideCancel className="tenant-editor-dialog monitoring-drawer"
      close={() => select(null)} submit={event => { event.preventDefault(); select(null) }}>
      <p className="tenant-muted monitoring-check-detail">{service.detail}</p>
      <DataTable label="Last five health checks" className="tenant-table" rows={service.history} rowKey={(row) => row.id ?? row.at ?? row.checkedAt}
        emptyMessage={empty} columns={[column('at', 'Time', row => auditTime(row.at ?? row.checkedAt)),
          column('status', 'Result', row => <TenantPill value={healthStatus(row)} />), column('ms', 'Response', row => Number.isFinite(row.responseMs) ? row.responseMs + ' ms' : '—')]} />
      <p className="tenant-muted">Health checks run every 5 minutes.</p>
    </UserDialog>}
    {alert && <UserDialog title="Alert details" label="Resolve" hideCancel showClose busy={busy} error={failure} submitDisabled={alert.status === 'Resolved'}
      className="tenant-editor-dialog monitoring-drawer" close={() => select(null)} submit={event => { event.preventDefault(); changeAlert('resolve') }}
      secondaryAction={alert.status === 'Open' ? <button className="tenant-secondary" type="button" disabled={busy} onClick={() => changeAlert('acknowledge')}>Acknowledge</button> : null}>
      <p>{alert.message}</p>
      <dl className="tenant-status-summary"><div><dt>First seen</dt><dd>{auditTime(alert.at)}</dd></div>
        <div><dt>Affected service</dt><dd>{alert.service}</dd></div>
        {alert.invoice && <div><dt>Affected invoice</dt><dd><Link to={invoiceDetailsPath(alert.invoice)}>{alert.invoice.number}</Link></dd></div>}
        <div><dt>Status</dt><dd><TenantPill value={alert.status} /></dd></div></dl>
    </UserDialog>}
  </div>
}

