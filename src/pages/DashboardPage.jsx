import { previewFixtures } from '../app/previewMode.js'
import { Activity, Building2, Cable, CircleAlert, ClipboardList, FileDown, FileUp, Landmark, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { sectionPath } from '../app/navigation.js'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { ftaIncomplete, invoiceOutcome, invoiceStatusCounts } from '../features/invoices/invoiceMonitoring.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { useMonitoring } from '../features/monitoring.js'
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

export default function DashboardPage() {
  const preview = previewFixtures && isTenantPreview()
  const { health } = useMonitoring(isTenantPreview())
  const localTenants = useLocalTenants()
  const retries = useReportingRetries()
  const rows = preview ? previewInvoiceRows(localTenants, null, null, retries) : []
  const tenants = {
    total:localTenants.length, active:localTenants.filter(row=>row.status==='Active').length,
    pending:localTenants.filter(row=>['In Onboarding','Pending Approval'].includes(row.status)).length,
    suspended:localTenants.filter(row=>row.status==='Suspended').length,
    parents:localTenants.filter(row=>row.type==='Parent Company').length, subsidiaries:localTenants.filter(row=>row.type==='Subsidiary').length,
  }
  const ar = rows.filter(row=>row.direction==='AR').length
  const ap = rows.length-ar
  const outcomes = invoiceStatusCounts(rows)
  const failed = rows.filter(row=>invoiceOutcome(row)==='Failed / rejected').length
  const usage = preview ? readCommercial().usage.filter(row=>row.month===billingMonth).reduce((sum,row)=>sum+row.ar+row.ap,0) : null
  const activity = localTenants.flatMap(tenant=>(tenant.audit ?? []).map(event=>({...event, tenant:tenant.name})))
    .sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,4)
  const months = Array.from({ length:6 }, (_, index) => {
    const [year,month] = billingMonth.split('-').map(Number)
    const time = new Date(Date.UTC(year,month-6+index,1))
    const key = time.toISOString().slice(0,7)
    return {key,label:new Intl.DateTimeFormat('en',{month:'short',timeZone:'UTC'}).format(time),
      amount:rows.filter(row=>row.issued?.startsWith(key)).length}
  })
  const chartMax = Math.max(1,...months.map(row=>row.amount))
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
    ['Usage volume this month (sent + received)', usage, Cable, 'billing-usage'],
  ]
  const today = new Date()

  return <div className="dashboard phase-dashboard tenants-view tenant-directory super-tenants">
    <PageHeader title="Platform Overview" description="Monitor your e-invoicing platform operations."
      actions={<time className="dashboard-updated" dateTime={today.toISOString()}>{displayDate(today)}</time>} />

    <dl className="phase-tenant-kpis four-column-kpis" aria-label="Key figures">
      {cards.map(([label, value, Icon, id]) => <div className="panel" key={label}>
        <dt><Icon size={14} aria-hidden="true" /><Link to={sectionPath(id)}>{label}</Link></dt>
        <dd>{typeof value === 'number' ? value.toLocaleString('en-AE') : '—'}{value == null && <> <small>Unavailable</small></>}</dd>
      </div>)}
    </dl>

    <div className="dashboard-analytics">
      <DashboardPanel title="Invoice Status Overview">
        {preview ? <>
          <div className="foundation-overview-links"><strong>{rows.length} invoices</strong><Link to={sectionPath('ar-invoices')}>AR invoices <strong>{ar}</strong></Link><Link to={sectionPath('ap-invoices')}>AP invoices <strong>{ap}</strong></Link></div>
          <ul className="dashboard-fta-list">
            {outcomes.map(([label,count])=>[label,count,['Delivered','FTA Confirmed'].includes(label)?'reported':['FTA Rejected','Peppol failed'].includes(label)?'failed':'pending']).map(([label, count, tone]) => <li className={'dashboard-fta-row fta-' + tone} key={label}>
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

    <DashboardPanel title="Invoice volume — Last 6 months" aside={preview ? <small className="tenant-muted">{rows.length} e-invoices</small> : null}>
      {preview ? <div className="dashboard-volume-chart" aria-label={rows.length + ' e-invoices'}>{months.map(({key,label,amount})=><div className="dashboard-volume-month" key={key}>
        <strong>{amount}</strong><div className="dashboard-volume-track"><span style={{height:(amount/chartMax)*100+'%'}} /></div><span>{label}</span>
      </div>)}</div> : <PageState message="Invoice volume is unavailable." />}
    </DashboardPanel>

    <DashboardPanel title="Recent invoice activity">
      <DataTable className="tenant-table" columns={recentColumns} rows={recent} label="Recent invoice activity" emptyMessage="No invoice activity is available." />
    </DashboardPanel>

    <div className="dashboard-operations">
      <DashboardPanel title="Recent platform activity">
        {preview ? <ul className="dashboard-activity-list">{activity.map(({ id, at, action, tenant }) => <li key={id}><span className="dashboard-activity-dot" aria-hidden="true" /><div><strong>{action}</strong><small>{tenant}</small></div><time dateTime={at}>{displayDate(at ? new Date(at) : today)}</time></li>)}</ul>
          : <PageState message="No platform activity is available." />}
      </DashboardPanel>
      <DashboardPanel title="System health" aside={<Activity size={16} aria-hidden="true" />}>
        <ul className="foundation-health">{health.map(service => <li key={service.id}><span>{service.name}</span><TenantPill value={service.status} /></li>)}</ul>
      </DashboardPanel>
    </div>
  </div>
}
