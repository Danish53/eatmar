import { ArrowRight, CircleAlert, Clock3, Inbox } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader } from '../components/FoundationUI.jsx'
import { canOpen, navigationItems, sectionPath } from '../app/navigation.js'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { billingUrl, money, monthlyRate, record } from '../features/billing/commercialModel.js'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { chartMonths, displayNumber, invoiceSeries, reportingSeries, SubscriptionChart, tenantSeries, TrendChart } from '../features/dashboard/OverviewCharts.jsx'
import { invoiceDetailsPath, invoiceId, invoiceOutcome } from '../features/invoices/invoiceMonitoring.js'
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
  ['All', () => true], ['Pending', row => row.exchange === 'Pending'],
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

function Counts({ values }) {
  return <dl className="overview-counts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayNumber(value)}</dd></div>)}</dl>
}

function Table({ label, rows, columns, rowKey }) {
  return <DataTable className="tenant-table" label={label} rows={rows} columns={columns} rowKey={rowKey} emptyMessage="No records yet" />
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
  const monthly = rows.filter(row => monthKey(issued(row)) === billingMonth)
  const commercial = preview && allowed('billing') ? readCommercial() : null
  const activeSubs = commercial?.subscriptions.filter(row => row.status === 'Active') ?? []
  const revenue = commercial && activeSubs.reduce((sum, row) => sum + monthlyRate(row, record(commercial.plans, row.planId)), 0)
  const overdue = commercial?.invoices.filter(row => row.status === 'Overdue') ?? []
  const outstanding = commercial && overdue.reduce((sum, row) => sum + row.amount, 0)
  const planNames = new Map([['Starter', 'var(--primary)'], ['Group', 'var(--accent)']])
  const countsByPlan = new Map()
  for (const row of activeSubs) {
    const name = record(commercial.plans, row.planId)?.name ?? 'Plan unavailable'
    countsByPlan.set(name, (countsByPlan.get(name) ?? 0) + 1)
    if (!planNames.has(name)) planNames.set(name, 'var(--muted)')
  }
  const plans = [...planNames].map(([name, color]) => ({ key: name, name, color, count: countsByPlan.get(name) ?? 0 }))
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
  const pending = tenants.filter(row => ['Invited', 'In Onboarding', 'Pending Approval'].includes(tenantDisplayStatus(row))).length
  const joins = tenants.filter(row => monthKey(joined(row)) === billingMonth).length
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
  const tenantMonths = chartMonths(billingMonth, '6').map(month => ({
    ...month, total: tenants.filter(row => monthKey(joined(row)) && monthKey(joined(row)) <= month.key).length,
  }))
  const pipeline = invoicePipeline(fta)
  const stuck = Math.max(0, pipeline[1][1].length - pipeline[2][1].length, pipeline[2][1].length - pipeline[3][1].length)
  const recent = newest(rows, issued, 6)
  const activity = activityFilters.map(([label, match]) => [label, recent.filter(match)])
  const stats = [
    ['Total tenants', displayNumber(isTenantAvailable ? tenants.length : null), joins ? '+' + displayNumber(joins) + ' this month' : null, allowed('tenants') && tenantBase],
    ['Active tenants', displayNumber(isTenantAvailable ? active : null), null, allowed('tenants') && tenantStatusPath('Active')],
    ['Monthly invoices (sent + received)', displayNumber(preview && canSeeInvoices ? monthly.length : null), null, invoicePath],
    ['Monthly revenue', revenue == null ? '—' : money(revenue), null, allowed('billing') && billingUrl('billing')],
  ]
  const selector = label => <select className="overview-period" aria-label={label + ' period'} value={period} onChange={event => setPeriod(event.target.value)}>
    {Object.entries(periods).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
  </select>
  const linkedTenant = (id, name) => <LinkOrText to={id && allowed('tenants') ? tenantPath(id) : null}>{name ?? '—'}</LinkOrText>

  return <div className="overview-dashboard tenants-view tenant-directory super-tenants">
    <PageHeader title="Overview" description="At a glance across your tenants, invoices, billing, and platform health." />

    <div className="overview-summary" aria-label="Key figures">
      {stats.map(([label, value, trend, path]) => <div className="panel overview-summary-card" key={label}>
        <LinkOrText to={path} className="overview-summary-link">
          <span>{label}</span><strong>{value}</strong><small className={trend ? 'overview-positive' : ''}>{trend ?? '—'}</small>
        </LinkOrText>
      </div>)}
    </div>

    <div className="overview-pair">
      <DashboardPanel chart title={'Invoice Volume — ' + periods[period]} aside={selector('Invoice volume')}>
        <TrendChart title="Invoice volume" months={invoiceMonths} series={invoiceSeries} type="bar" />
        <p className="tenant-muted">{preview && canSeeInvoices ? 'Total this month: ' + displayNumber(monthly.length) + ' invoices (sent + received)' : 'Invoice data is unavailable.'}</p>
      </DashboardPanel>
      <DashboardPanel chart title={'FTA Reporting — ' + periods[period]} aside={selector('FTA reporting')}>
        <TrendChart title="FTA reporting" months={ftaMonths} series={reportingSeries} type="line" />
        {stuck > 0 && <p className="overview-error">{displayNumber(stuck)} {stuck === 1 ? 'invoice stuck' : 'invoices stuck'} before FTA reporting</p>}
      </DashboardPanel>
    </div>

    <div className="overview-pair">
      <DashboardPanel title="Tenant Growth">
        <TrendChart title="Tenant growth" months={tenantMonths} series={tenantSeries} type="area" compact legend={false} />
        <Counts values={[['Total', isTenantAvailable ? tenants.length : null], ['Active', isTenantAvailable ? active : null], ['Pending', isTenantAvailable ? pending : null]]} />
        <h3>Tenant Snapshot</h3>
        <Table label="Tenant snapshot" rows={newest(tenants, joined, 6)} columns={[
          { id: 'name', label: 'Tenant', render: row => linkedTenant(row.id, companyName(row)) },
          { id: 'type', label: 'Type', render: companyType },
          { id: 'status', label: 'Status', render: row => <TenantPill value={tenantDisplayStatus(row)} /> },
          { id: 'joined', label: 'Joined', render: row => date(joined(row)) },
        ]} />
        {allowed('tenants') && <Link className="overview-footer-link" to={tenantBase}>View all tenants</Link>}
      </DashboardPanel>
      <DashboardPanel title="Billing & Revenue">
        <SubscriptionChart plans={plans} total={commercial ? activeSubs.length : null} />
        <h3>Subscriptions</h3>
        <Table label="Subscriptions by plan" rows={commercial ? plans : []} rowKey={plan => plan.key} columns={[
          { id: 'name', label: 'Plan' }, { id: 'count', label: 'Count' },
          { id: 'share', label: 'Share', render: plan => {
            const percentage = activeSubs.length ? Math.round(plan.count / activeSubs.length * 100) : 0
            return <div className="overview-plan-share"><progress aria-label={plan.name + ' subscription share'} max={100} value={percentage} style={{ '--plan-color': plan.color }} /><span>{percentage}%</span></div>
          } },
        ]} />
        <dl className="overview-facts">{[['Total revenue this month (MRR)', revenue], ['Outstanding', outstanding], ['Overdue', outstanding]].map(([label, amount]) =>
          <div key={label}><dt>{label}</dt><dd>{amount == null ? '—' : money(amount)}</dd></div>)}</dl>
        {allowed('billing') && <Link className="overview-footer-link" to={billingUrl('billing')}>View billing</Link>}
      </DashboardPanel>
    </div>

    <DashboardPanel title="Invoice Activity">
      <div className="company-view-switch overview-activity-tabs" role="group" aria-label="Invoice activity filter">{activity.map(([label, matching]) =>
        <button type="button" key={label} aria-pressed={activityFilter === label} onClick={() => setActivityFilter(label)}>{label} <span>{matching.length}</span></button>)}</div>
      <Table label="Recent invoice activity" rows={activity.find(([label]) => label === activityFilter)[1]} rowKey={row => row.tenantId + ':' + row.direction + ':' + invoiceId(row)} columns={[
        { id: 'number', label: 'Invoice ID', render: row => <Link to={invoiceDetailsPath(row)} state={{ listUrl: '/dashboard' }}>{row.number ?? invoiceId(row)}</Link> },
        { id: 'tenant', label: 'Tenant', render: row => linkedTenant(row.tenantId, row.tenant) },
        { id: 'gross', label: 'Total', render: row => row.gross == null ? '—' : money(row.gross, row.currency) },
        { id: 'exchange', label: 'Status', render: row => <TenantPill value={row.exchange} /> },
        { id: 'reporting', label: 'FTA', render: row => allowed('fta-reporting') ? <TenantPill value={row.reporting} /> : '—' },
        { id: 'issued', label: 'Date', render: row => date(issued(row)) },
      ]} />
      {invoicePath && <Link className="overview-footer-link" to={invoicePath}>View all invoices</Link>}
    </DashboardPanel>

    <DashboardPanel title="Support SLA" className="overview-support" aside={allowed('support-tickets') &&
      <Link className="tenant-secondary" to={supportPath}>Review open tickets <ArrowRight size={14} aria-hidden="true" /></Link>}>
      <dl className="overview-support-counts">{supportCounts.map(([label, value, Icon]) => <div key={label}
        className={label === 'SLA breached' && value > 0 ? 'overview-support-alert' : undefined}>
        <Icon size={17} aria-hidden="true" /><dt>{label}</dt><dd>{displayNumber(preview && allowed('support-tickets') ? value : null)}</dd>
      </div>)}</dl>
      <div className="overview-support-queue">
        <h3>Open Ticket Queue</h3>
      <Table label="Open ticket queue" rows={newest(queue, row => row.createdAt, 3)} columns={[
        { id: 'id', label: 'Ticket', render: row => <Link to={ticketPath(row.id)}>{row.id}</Link> },
        { id: 'tenant', label: 'Tenant', render: row => row.tenantName ?? local.find(tenant => tenant.id === row.tenantId)?.name ?? '—' },
        { id: 'priority', label: 'Priority', render: row => <TenantPill value={row.priority} /> },
        { id: 'status', label: 'Status', render: row => <TenantPill value={row.status} /> },
        { id: 'createdAt', label: 'Created', render: row => date(row.createdAt) },
      ]} />
      </div>
    </DashboardPanel>
  </div>
}
