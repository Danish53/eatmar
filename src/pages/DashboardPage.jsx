import { ArrowRight, CircleAlert, Clock3, Inbox } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader } from '../components/FoundationUI.jsx'
import { canOpen, navigationItems, sectionPath } from '../app/navigation.js'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { money } from '../features/billing/commercialModel.js'
import { chartMonths, displayNumber, invoiceSeries, reportingSeries, TrendChart } from '../features/dashboard/OverviewCharts.jsx'
import { ftaIncomplete, invoiceDetailsPath, invoiceId, invoiceOutcome, isDraft } from '../features/invoices/invoiceMonitoring.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { invoicePipeline } from '../features/monitoring.js'
import { readSupportPreview, ticketSla } from '../features/supportTickets.js'
import { tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { formatTenantDate } from '../features/tenants/model.js'
import { companyName, companyType } from '../features/tenants/tenantDirectoryModel.js'
import { isTenantPreview, tenantDisplayStatus } from '../features/tenants/tenantFlowData.js'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { readManagedAccount } from '../features/users/api.js'
import { usePlatformPolicy } from '../features/users/platformPolicy.js'
import '../styles/tenantDirectory.css'
import '../styles/overviewDashboard.css'

const periods = { 6: 'Last 6 Months', 12: 'Last 12 Months', year: 'This Year' }
const openTicket = row => !['Resolved', 'Closed'].includes(row.status)
const activityFilters = [
  ['All', () => true], ['Pending', row => row.exchange === 'Pending' && !isDraft(row)],
  ['FTA Reports', row => ['Reported', 'Confirmed'].includes(row.reporting)],
  ['Errors', row => invoiceOutcome(row) === 'Failed / rejected'],
]
const tenantPath = id => tenantBase + '/' + encodeURIComponent(id)
const tenantStatusPath = status => tenantBase + '?' + new URLSearchParams({ status })
const supportPath = sectionPath('support-tickets')
const date = value => Number.isFinite(Date.parse(value)) ? formatTenantDate(value) : '—'
const monthKey = value => String(value ?? '').slice(0, 7)
const joined = row => row.joinedAt ?? row.joined
const issued = row => row.issuedAt ?? row.issued
const newest = (rows, value, limit) => [...rows].sort((a, b) => String(value(b) ?? '').localeCompare(String(value(a) ?? ''))).slice(0, limit)
const ticketPath = id => supportPath + '?' + new URLSearchParams({ ticket: id })

function DashboardPanel({ title, aside, chart = false, className = '', children }) {
  return <section className={'panel dashboard-panel' + (chart ? ' overview-chart-card' : '') + (className ? ' ' + className : '')}>
    <header className="overview-panel-heading"><h2>{title}</h2>{aside}</header>
    {children}
  </section>
}

function Cell({ main, sub }) {
  return <div className="overview-cell"><strong>{main}</strong><small>{sub}</small></div>
}

function Table({ label, rows, columns, rowKey, className = '' }) {
  return <DataTable className={'tenant-table ' + className} label={label} rows={rows} columns={columns} rowKey={rowKey} emptyMessage="No records yet" />
}

function LinkOrText({ to, children, className }) {
  return to ? <Link to={to} className={className}>{children}</Link> : children
}

export default function DashboardPage() {
  const [period, setPeriod] = useState('6')
  const [activityFilter, setActivityFilter] = useState('All')
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const allowed = id => canOpen(navigationItems.find(item => item.id === id), account)
  const local = useLocalTenants()
  const retries = useReportingRetries()
  const policy = usePlatformPolicy()
  const tenants = preview && allowed('tenants') ? local : []
  const rows = preview ? previewInvoiceRows(local, null, null, retries).filter(row => allowed(row.direction === 'AP' ? 'ap-invoices' : 'ar-invoices')) : []
  const fta = allowed('fta-reporting') ? rows : []
  const tickets = preview && allowed('support-tickets') ? readSupportPreview().rows : []
  const queue = tickets.filter(openTicket)
  const now = Date.now()
  const breached = queue.filter(row => ticketSla(row, policy.invoicing.highPriorityHours, now).overdue).length
  const supportCounts = [
    ['Open', queue.filter(row => ['New', 'Open'].includes(row.status)).length, Inbox],
    ['In progress', queue.filter(row => row.status === 'In Progress').length, Clock3],
    ['SLA breached', breached, CircleAlert],
  ]
  const active = tenants.filter(row => tenantDisplayStatus(row) === 'Active').length
  const pending = tenants.filter(row => ['In Onboarding', 'Pending Approval'].includes(tenantDisplayStatus(row))).length
  const isTenantAvailable = preview && allowed('tenants')
  const canSeeInvoices = allowed('ar-invoices') || allowed('ap-invoices')
  const invoicePath = allowed('ar-invoices') ? sectionPath('ar-invoices') : allowed('ap-invoices') ? sectionPath('ap-invoices') : undefined
  const currentMonths = chartMonths(billingMonth, period)
  const invoiceMonths = currentMonths.map(month => {
    const matches = rows.filter(row => monthKey(issued(row)) === month.key)
    return { ...month, AR: matches.filter(row => row.direction === 'AR').length, AP: matches.filter(row => row.direction === 'AP').length }
  })
  const ftaMonths = currentMonths.map(month => {
    const matches = fta.filter(row => monthKey(issued(row)) === month.key)
    return { ...month, ...Object.fromEntries(reportingSeries.map(({ key }) => [key, matches.filter(row => row.reporting === key).length])) }
  })
  const pipeline = invoicePipeline(fta)
  const stuck = Math.max(0, pipeline[1][1].length - pipeline[2][1].length, pipeline[2][1].length - pipeline[3][1].length)
  const recent = newest(rows, issued, 6)
  const activity = activityFilters.map(([label, match]) => [label, recent.filter(match)])
  const invoiceData = preview && canSeeInvoices
  const count = rows => displayNumber(invoiceData ? rows.length : null)
  const failed = rows.filter(row => invoiceOutcome(row) === 'Failed / rejected')
  const inProgress = rows.filter(row => invoiceOutcome(row) === 'Pending')
  const unconfirmed = rows.filter(ftaIncomplete)
  const submitted = rows.filter(row => !isDraft(row))
  const successRate = submitted.length ? Math.round(submitted.filter(row => row.reporting === 'Confirmed').length / submitted.length * 100) + '%' : '—'
  const since = new Date(now - 30 * 86400000).toISOString().slice(0, 10)
  const lastMonth = rows.filter(row => String(issued(row) ?? '').slice(0, 10) >= since)
  const ftaPath = allowed('fta-reporting') ? sectionPath('fta-reporting') : undefined
  const withFilter = (path, query) => path && path + (path.includes('?') ? '&' : '?') + new URLSearchParams(query)
  const failedTenants = new Set(failed.map(row => row.tenantId).filter(Boolean)).size
  const suspended = tenants.filter(row => tenantDisplayStatus(row) === 'Suspended').length
  const tenantCount = value => displayNumber(isTenantAvailable ? value : null)
  const tenantsPath = allowed('tenants') && tenantBase
  const kpis = [
    ['Invoices, last 30 days', count(lastMonth), invoicePath, ''],
    ['FTA success rate', invoiceData ? successRate : '—', withFilter(invoicePath, { fta: 'Confirmed' }), ''],
    ['Failed invoices', count(failed), withFilter(invoicePath, { fta: 'Rejected' }), failed.length ? 'overview-alert' : ''],
    ['Pending invoices', count(inProgress), withFilter(invoicePath, { status: 'Pending' }), ''],
    ['FTA not confirmed', invoiceData ? displayNumber(unconfirmed.length) : '—', ftaPath, unconfirmed.length ? 'overview-warning' : ''],
    ['Total tenants', tenantCount(tenants.length), tenantsPath, ''],
    ['Active tenants', tenantCount(active), allowed('tenants') && tenantStatusPath('Active'), ''],
    ['Pending approval', tenantCount(pending), allowed('tenants') && tenantStatusPath('Pending Approval'), pending ? 'overview-warning' : ''],
    ['Suspended tenants', tenantCount(suspended), allowed('tenants') && tenantStatusPath('Suspended'), suspended ? 'overview-warning' : ''],
    ['Tenants with failures', invoiceData ? displayNumber(failedTenants) : '—', invoicePath, failedTenants ? 'overview-alert' : ''],
  ]
  const selector = label => <select className="overview-period" aria-label={label + ' period'} value={period} onChange={event => setPeriod(event.target.value)}>
    {Object.entries(periods).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
  </select>
  const linkedTenant = (id, name) => <LinkOrText to={id && allowed('tenants') ? tenantPath(id) : null}>{name ?? '—'}</LinkOrText>

  return <div className="overview-dashboard tenants-view tenant-directory super-tenants">
    <PageHeader title="Overview" description="At a glance across your tenants, invoices, billing, and platform health." />

    <div className="overview-summary overview-kpis" aria-label="Key figures">{kpis.map(([label, value, path, tone]) =>
      <div className={'panel overview-summary-card ' + tone} key={label}>
        <LinkOrText to={path} className="overview-summary-link"><span>{label}</span><strong>{value}</strong></LinkOrText>
      </div>)}</div>

    <div className="overview-pair">
      <DashboardPanel chart title={'Invoice Volume — ' + periods[period]} aside={selector('Invoice volume')}>
        <TrendChart title="Invoice volume" months={invoiceMonths} series={invoiceSeries} type="bar" />
        <p className="tenant-muted">{preview && canSeeInvoices ? 'Last 30 days: ' + displayNumber(lastMonth.length) + ' invoices (sent + received)' : 'Invoice data is unavailable.'}</p>
      </DashboardPanel>
      <DashboardPanel chart title={'FTA Reporting — ' + periods[period]} aside={selector('FTA reporting')}>
        <TrendChart title="FTA reporting" months={ftaMonths} series={reportingSeries} type="line" />
        {stuck > 0 && <p className="overview-error">{displayNumber(stuck)} {stuck === 1 ? 'invoice stuck' : 'invoices stuck'} before FTA reporting</p>}
      </DashboardPanel>
    </div>

    <DashboardPanel title="Invoice Activity" className="overview-activity" aside={invoicePath && <Link className="tenant-secondary" to={invoicePath}>View all <ArrowRight size={14} aria-hidden="true" /></Link>}>
      <div className="company-view-switch overview-activity-tabs" role="group" aria-label="Invoice activity filter">{activity.map(([label, matching]) =>
        <button type="button" key={label} aria-pressed={activityFilter === label} onClick={() => setActivityFilter(label)}>{label} <span>{matching.length}</span></button>)}</div>
      <Table label="Recent invoice activity" className="overview-slim" rows={activity.find(([label]) => label === activityFilter)[1]} rowKey={row => row.tenantId + ':' + row.direction + ':' + invoiceId(row)} columns={[
        { id: 'number', label: 'Invoice', render: row => <Cell main={<Link to={invoiceDetailsPath(row)} state={{ listUrl: '/dashboard' }}>{row.number ?? invoiceId(row)}</Link>} sub={linkedTenant(row.tenantId, row.tenant)} /> },
        { id: 'direction', label: 'Type', render: row => row.direction === 'AR' ? 'Sent' : 'Received' },
        { id: 'gross', label: 'Amount', className: 'overview-amount', render: row => row.gross == null ? '—' : money(row.gross, row.currency) },
        { id: 'exchange', label: 'Delivery', render: row => <TenantPill value={row.exchange} /> },
        { id: 'reporting', label: 'FTA', render: row => allowed('fta-reporting') ? <TenantPill value={row.reporting} /> : '—' },
        { id: 'issued', label: 'Issued', render: row => date(issued(row)) },
      ]} />
    </DashboardPanel>

    <div className="overview-pair">
      <DashboardPanel title="Recent Tenants" aside={allowed('tenants') && <Link className="tenant-secondary" to={tenantBase}>View all <ArrowRight size={14} aria-hidden="true" /></Link>}>
        <Table label="Recent tenants" className="overview-slim" rows={newest(tenants, joined, 5)} columns={[
          { id: 'name', label: 'Tenant', render: row => <Cell main={linkedTenant(row.id, companyName(row))} sub={companyType(row)} /> },
          { id: 'status', label: 'Status', render: row => <TenantPill value={tenantDisplayStatus(row)} /> },
          { id: 'joined', label: 'Joined', render: row => date(joined(row)) },
        ]} />
      </DashboardPanel>
      <DashboardPanel title="Support SLA" className="overview-support" aside={allowed('support-tickets') &&
        <Link className="tenant-secondary" to={supportPath}>Review open tickets <ArrowRight size={14} aria-hidden="true" /></Link>}>
        <dl className="overview-support-counts">{supportCounts.map(([label, value, Icon]) => <div key={label}
          className={label === 'SLA breached' && value > 0 ? 'overview-support-alert' : undefined}>
          <Icon size={17} aria-hidden="true" /><dt>{label}</dt><dd>{displayNumber(preview && allowed('support-tickets') ? value : null)}</dd>
        </div>)}</dl>
        <div className="overview-support-queue">
          <h3>Open Ticket Queue</h3>
        <Table label="Open ticket queue" className="overview-slim" rows={newest(queue, row => row.createdAt, 3)} columns={[
          { id: 'id', label: 'Ticket', render: row => <Link to={ticketPath(row.id)}>{row.id}</Link> },
          { id: 'tenant', label: 'Tenant', render: row => row.tenantName ?? local.find(tenant => tenant.id === row.tenantId)?.name ?? '—' },
          { id: 'priority', label: 'Priority', render: row => <TenantPill value={row.priority} /> },
          { id: 'status', label: 'Status', render: row => <TenantPill value={row.status} /> },
          { id: 'createdAt', label: 'Created', render: row => date(row.createdAt) },
        ]} />
        </div>
      </DashboardPanel>
    </div>
  </div>
}
