import { previewFixtures } from '../app/previewMode.js'
import { Activity, Building2, Cable, CircleAlert, ClipboardList, FileDown, FileUp, Landmark, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageState } from '../components/FoundationUI.jsx'
import { sectionPath } from '../app/navigation.js'
import { previewActivity, previewTenantCounts } from '../features/dashboard/foundationPreview.js'
import { awaitingReport, previewInvoices } from '../features/invoices/invoicePreview.js'
import '../styles/dashboard.css'

const formatDate = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeZone: 'Asia/Dubai' })
const displayDate = (date) => formatDate.format(new Date(date))
const sourceLabels = { Portal: 'ASP Portal', ERP: 'ERP Integration', API: 'API Integration', Peppol: 'Peppol Network' }
const recentColumns = [
  { id: 'number', label: 'Invoice number' },
  { id: 'tenant', label: 'Tenant' },
  { id: 'type', label: 'Invoice type', render: ({ direction, document }) => direction + ' · ' + document },
  { id: 'source', label: 'Source', render: ({ source }) => sourceLabels[source] ?? source },
  { id: 'state', label: 'Delivery / receipt', render: ({ state }) => <Status value={state} /> },
  { id: 'fta', label: 'FTA reporting', render: (invoice) => <><Status value={invoice.fta} />{awaitingReport(invoice) && <small className="foundation-incomplete">Incomplete</small>}</> },
  { id: 'issued', label: 'Date', render: ({ issued }) => <time dateTime={issued}>{displayDate(issued)}</time> },
]

function Status({ value }) {
  const tone = ['Failed', 'Rejected'].includes(value) ? 'critical' : ['Pending', 'Processing'].includes(value) ? 'warning' : 'success'
  return <span className={'dashboard-severity severity-' + tone}>{value}</span>
}

function DashboardPanel({ title, aside, children }) {
  return <section className="panel dashboard-panel">
    <header className="panel-heading"><h2>{title}</h2>{aside}</header>
    {children}
  </section>
}

export default function DashboardPage() {
  const preview = previewFixtures
  const rows = preview ? previewInvoices : []
  const tenants = preview ? previewTenantCounts : {}
  const ar = rows.filter(({ direction }) => direction === 'AR').length
  const ap = rows.length - ar
  const failed = rows.filter(({ state }) => ['Failed', 'Rejected'].includes(state)).length
  const processed = rows.filter(({ state }) => ['Delivered', 'Received'].includes(state)).length
  const pending = rows.length - failed - processed
  const pendingFta = rows.filter(({ fta }) => fta === 'Pending').length
  const incomplete = rows.filter(awaitingReport).length
  const recent = [...rows].sort((a, b) => b.issued.localeCompare(a.issued)).slice(0, 6)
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

  return <div className="dashboard phase-dashboard">
    <header className="dashboard-header">
      <div className="dashboard-title"><h1>Platform Overview</h1><p>Monitor your e-invoicing platform operations.</p></div>
      <div className="dashboard-controls">
        <time className="dashboard-updated" dateTime={today.toISOString()}>{displayDate(today)}</time>
      </div>
    </header>

    <section className="dashboard-kpis" aria-label="Key figures">
      {cards.map(([label, value, Icon, id]) => <section className="panel dashboard-kpi" key={label}>
        <div className="dashboard-kpi-header"><span className="dashboard-kpi-icon"><Icon size={15} aria-hidden="true" /></span><h2><Link to={sectionPath(id)}>{label}</Link></h2></div>
        <div className="dashboard-kpi-value"><strong>{value ?? '—'}</strong>{value == null && <span>Unavailable</span>}</div>
      </section>)}
    </section>

    <div className="dashboard-analytics">
      <DashboardPanel title="Invoice overview">
        {preview ? <>
          <div className="foundation-overview-links"><Link to={sectionPath('ar-invoices')}>AR invoices <strong>{ar}</strong></Link><Link to={sectionPath('ap-invoices')}>AP invoices <strong>{ap}</strong></Link></div>
          <ul className="dashboard-fta-list">
            {[['Successfully processed', processed, 'reported'], ['Pending processing', pending, 'pending'], ['Failed / rejected', failed, 'failed']].map(([label, count, tone]) => <li className={'dashboard-fta-row fta-' + tone} key={label}>
              <span>{label}</span><strong>{count}</strong><div className="dashboard-fta-track" aria-hidden="true"><span style={{ width: (100 * count / rows.length) + '%' }} /></div>
            </li>)}
          </ul>
          {incomplete > 0 && <p className="dashboard-incomplete dashboard-fta-note"><CircleAlert size={14} aria-hidden="true" /><span><strong>{incomplete} delivered invoices</strong> are incomplete until FTA reporting succeeds.</span></p>}
        </> : <PageState message="Invoice overview is unavailable." />}
      </DashboardPanel>

      <DashboardPanel title="Tenant overview" aside={<Link to={sectionPath('tenants')}>View tenants</Link>}>
        {preview ? <dl className="foundation-tenant-summary">
          {[['Total tenants', 'total'], ['Active', 'active'], ['Pending onboarding', 'pending'], ['Suspended', 'suspended'], ['Parent companies', 'parents'], ['Subsidiaries', 'subsidiaries']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{tenants[key]}</dd></div>)}
        </dl> : <PageState message="Tenant overview is unavailable." />}
      </DashboardPanel>
    </div>

    <DashboardPanel title="Recent invoice activity">
      <DataTable columns={recentColumns} rows={recent} label="Recent invoice activity" emptyMessage="No invoice activity is available." />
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
