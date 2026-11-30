import { previewFixtures } from '../app/previewMode.js'
import { Activity, Building2, Cable, CircleAlert, ClipboardList, FileDown, FileUp, Landmark, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { sectionPath } from '../app/navigation.js'
import { previewActivity, previewTenantCounts } from '../features/dashboard/foundationPreview.js'
import { ftaIncomplete } from '../features/invoices/invoiceMonitoring.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import '../styles/dashboard.css'
import '../styles/tenantDirectory.css'

const formatDate = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeZone: 'Asia/Dubai' })
const displayDate = (date) => formatDate.format(new Date(date))
const sourceLabels = { Portal: 'ASP Portal', ERP: 'ERP Integration', API: 'API Integration', Peppol: 'Peppol Network' }
const recentColumns = [
  { id: 'number', label: 'Invoice number' },
  { id: 'tenant', label: 'Tenant' },
  { id: 'type', label: 'Invoice type', render: ({ direction, invoiceType }) => [direction, invoiceType].filter(Boolean).join(' · ') },
  { id: 'source', label: 'Source', render: ({ source }) => sourceLabels[source] ?? source },
  { id: 'state', label: 'Delivery / receipt', render: ({ exchange }) => <TenantPill value={exchange} /> },
  { id: 'fta', label: 'FTA reporting', render: (invoice) => <><TenantPill value={invoice.reporting} />{ftaIncomplete(invoice) && <small className="foundation-incomplete">Incomplete</small>}</> },
  { id: 'issued', label: 'Date', render: ({ issued }) => <time dateTime={issued}>{displayDate(issued)}</time> },
]

function DashboardPanel({ title, aside, children }) {
  return <section className="panel dashboard-panel">
    <header className="panel-heading"><h2>{title}</h2>{aside}</header>
    {children}
  </section>
}

function InvoiceActivityChart({ rows }) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const points = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (6 - index))
    const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const dayRows = rows.filter((row) => String(row.issued ?? '').slice(0, 10) === key)
    return {
      date: key,
      label: new Intl.DateTimeFormat('en-AE', { day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' }).format(date),
      sent: dayRows.filter(({ direction }) => direction === 'AR').length,
      received: dayRows.filter(({ direction }) => direction === 'AP').length,
    }
  })
  const highest = Math.max(0, ...points.flatMap(({ sent, received }) => [sent, received]))
  const ceiling = Math.max(2, Math.ceil(highest / 2) * 2)

  if (!rows.length) return <p className="dashboard-empty">No invoice activity is available for this period.</p>

  return <>
    <p className="dashboard-chart-caption">Last 7 days · By invoice issue date</p>
    <div className="dashboard-legend" aria-hidden="true"><span><i className="sent-key" /> AR invoices</span><span><i className="received-key" /> AP invoices</span></div>
    <div className="dashboard-chart" role="img" aria-label="Invoice activity during the last 7 days">
      <div className="dashboard-chart-axis" aria-hidden="true">{[ceiling, ceiling / 2, 0].map((value) => <span key={value}>{value}</span>)}</div>
      <div className="dashboard-chart-main">
        <div className="dashboard-chart-bars" style={{ '--chart-columns': points.length }}>
          {points.map(({ date, label, sent, received }) => <div className="dashboard-bar-pair" key={date} title={label + ': ' + sent + ' AR, ' + received + ' AP'}>
            <span className="sent-key" style={{ height: (sent / ceiling * 100) + '%' }} />
            <span className="received-key" style={{ height: (received / ceiling * 100) + '%' }} />
          </div>)}
        </div>
        <div className="dashboard-chart-labels" style={{ '--chart-columns': points.length }}>{points.map(({ date, label }) => <span key={date}>{label}</span>)}</div>
      </div>
    </div>
    <ul className="dashboard-sr-only">{points.map(({ date, sent, received }) => <li key={date}>{date}: {sent} AR invoices and {received} AP invoices</li>)}</ul>
  </>
}

export default function DashboardPage() {
  const preview = previewFixtures && isTenantPreview()
  const localTenants = useLocalTenants()
  const retries = useReportingRetries()
  const rows = preview ? previewInvoiceRows(localTenants, null, null, retries) : []
  const tenants = preview ? previewTenantCounts : {}
  const ar = rows.filter(({ direction }) => direction === 'AR').length
  const ap = rows.length - ar
  const failed = rows.filter(row => row.exchange === 'Failed' || ['Rejected', 'Withdrawn'].includes(row.reporting) || row.validation === 'Failed').length
  const processed = rows.filter(row => row.reporting === 'Confirmed' && row.exchange !== 'Failed').length
  const pending = Math.max(0, rows.length - failed - processed)
  const pendingFta = rows.filter(row => ['Not reported', 'Reporting', 'Reported'].includes(row.reporting)).length
  const incomplete = rows.filter(ftaIncomplete).length
  const recent = [...rows].sort((a, b) => String(b.issued ?? '').localeCompare(String(a.issued ?? ''))).slice(0, 6)
  const cards = [
    ['Total Tenants', tenants.total, Building2, 'tenants'],
    ['Active Tenants', tenants.active, ShieldCheck, 'tenants'],
    ['Pending Onboarding', tenants.pending, ClipboardList, 'tenants'],
    ['Total AR Invoices', preview ? ar : null, FileUp, 'ar-invoices'],
    ['Total AP Invoices', preview ? ap : null, FileDown, 'ap-invoices'],
    ['Failed / Rejected Invoices', preview ? failed : null, CircleAlert, 'ar-invoices'],
    ['Pending FTA Reporting', preview ? pendingFta : null, Landmark, 'fta-reporting'],
    ['Active Integrations', null, Cable, 'integrations'],
  ]
  const today = new Date()

  return <div className="dashboard phase-dashboard tenants-view tenant-directory super-tenants">
    <PageHeader title="Platform Overview" description="Monitor your e-invoicing platform operations."
      actions={<time className="dashboard-updated" dateTime={today.toISOString()}>{displayDate(today)}</time>} />

    <dl className="phase-tenant-kpis four-column-kpis" aria-label="Key figures">
      {cards.map(([label, value, Icon, id]) => <div className="panel" key={label}>
        <dt><Icon size={14} aria-hidden="true" /><Link to={sectionPath(id)}>{label}</Link></dt>
        <dd>{value ?? '—'}{value == null && <> <small>Unavailable</small></>}</dd>
      </div>)}
    </dl>

    <DashboardPanel title="Invoice activity">
      {preview ? <InvoiceActivityChart rows={rows} /> : <PageState message="Invoice activity is unavailable." />}
    </DashboardPanel>

    <div className="dashboard-analytics">
      <DashboardPanel title="Invoice overview">
        {preview ? <>
          <div className="foundation-overview-links"><Link to={sectionPath('ar-invoices')}>AR invoices <strong>{ar}</strong></Link><Link to={sectionPath('ap-invoices')}>AP invoices <strong>{ap}</strong></Link></div>
          <ul className="dashboard-fta-list">
            {[['FTA confirmed', processed, 'reported'], ['Pending processing', pending, 'pending'], ['Failed / rejected', failed, 'failed']].map(([label, count, tone]) => <li className={'dashboard-fta-row fta-' + tone} key={label}>
              <span>{label}</span><strong>{count}</strong><div className="dashboard-fta-track" aria-hidden="true"><span style={{ width: (rows.length ? 100 * count / rows.length : 0) + '%' }} /></div>
            </li>)}
          </ul>
          {incomplete > 0 && <p className="dashboard-incomplete dashboard-fta-note"><CircleAlert size={14} aria-hidden="true" /><span><strong>{incomplete} delivered invoices</strong> are incomplete until FTA confirms reporting.</span></p>}
        </> : <PageState message="Invoice overview is unavailable." />}
      </DashboardPanel>

      <DashboardPanel title="Tenant overview" aside={<Link to={sectionPath('tenants')}>View tenants</Link>}>
        {preview ? <dl className="foundation-tenant-summary">
          {[['Total tenants', 'total'], ['Active', 'active'], ['Pending onboarding', 'pending'], ['Suspended', 'suspended'], ['Parent companies', 'parents'], ['Subsidiaries', 'subsidiaries']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{tenants[key]}</dd></div>)}
        </dl> : <PageState message="Tenant overview is unavailable." />}
      </DashboardPanel>
    </div>

    <DashboardPanel title="Recent invoice activity">
      <DataTable className="tenant-table" columns={recentColumns} rows={recent} label="Recent invoice activity" emptyMessage="No invoice activity is available." />
    </DashboardPanel>

    <div className="dashboard-operations">
      <DashboardPanel title="Recent platform activity">
        {preview ? <ul className="dashboard-activity-list">{previewActivity.map(({ date, title, detail }) => <li key={title}><span className="dashboard-activity-dot" aria-hidden="true" /><div><strong>{title}</strong><small>{detail}</small></div><time dateTime={date}>{displayDate(date)}</time></li>)}</ul>
          : <PageState message="No platform activity is available." />}
      </DashboardPanel>
      <DashboardPanel title="System health" aside={<Activity size={16} aria-hidden="true" />}>
        <ul className="foundation-health">{['Invoice processing', 'Peppol connectivity', 'FTA reporting', 'Integration services'].map((service) => <li key={service}><span>{service}</span><span>Unavailable</span></li>)}</ul>
      </DashboardPanel>
    </div>
  </div>
}
