import { Activity, CircleAlert, Headphones, Gauge, FileText, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { sectionPath } from '../../app/navigation.js'
import { alerts, formatCount, invoiceCounts, metrics, quotas, ticketCounts } from './data.js'
import { dateKey, hasValidRange } from './ranges.js'

const fta = metrics.find(({ id }) => id === 'fta')
const ftaRows = [['Reported', fta.total], ...fta.items]

function SourceState({ source, label }) {
  if (source.error) return <p className="dashboard-source-state" role="status">{label} unavailable. Refresh to try again.</p>
  if (!source.data) return <p className="dashboard-source-state" role="status">Loading {label.toLowerCase()}…</p>
  return null
}

export function MetricCard({ metric }) {
  const { id, icon: Icon, label, total, context, items = [], sample, source, attention, wide } = metric

  return (
    <section className={'panel dashboard-kpi' + (wide ? ' dashboard-kpi-wide' : '')} aria-busy={source?.loading || undefined}>
      <div className="dashboard-kpi-header">
        <span className="dashboard-kpi-icon"><Icon size={16} aria-hidden="true" /></span>
        <h2><Link to={sectionPath(id)}>{label}</Link></h2>
        {sample && <span className="dashboard-sample">Sample</span>}
      </div>
      <div className="dashboard-kpi-value"><strong>{total == null ? '—' : formatCount(total)}</strong><span>{context}</span></div>
      {source && !source.data ? <SourceState source={source} label={label} /> : (
        <dl className="dashboard-kpi-breakdown">{items.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{formatCount(value)}</dd></div>
        ))}</dl>
      )}
      {attention && <p className="dashboard-incomplete"><CircleAlert size={13} aria-hidden="true" /><span><strong>{formatCount(attention.count)}</strong> {attention.label}</span></p>}
    </section>
  )
}

export function OverviewMetrics({ tenants, users }) {
  const tenantMetric = metrics.find(({ id }) => id === 'tenants')
  const userMetric = metrics.find(({ id }) => id === 'users')
  const sentToday = invoiceCounts[0].today
  const receivedToday = invoiceCounts[1].today
  const invoices = [
    ['Sent today', sentToday], ['Received today', receivedToday],
    ...invoiceCounts.slice(2).map(({ status, today }) => [status, today]),
  ]
  const supportCounts = Object.fromEntries(ticketCounts)
  const cards = [
    { ...tenantMetric, total: tenants.data?.total, items: tenants.data?.items, context: 'Total tenants', source: tenants },
    { id: 'invoices', label: 'Invoices', icon: FileText, total: sentToday + receivedToday, context: 'Sent + received today', items: invoices, sample: true },
    { ...fta, context: 'Reported this month', items: fta.items, sample: true, attention: { count: fta.warning.count, label: 'delivered, FTA incomplete' } },
    { ...userMetric, total: users.data?.total, context: 'Total users', source: users,
      items: users.data ? [['Platform staff', users.data.staff], ['Tenant users', users.data.tenantUsers], ['MFA disabled', users.data.mfaOff]] : [] },
    { id: 'quota', label: 'Quota watch', icon: Gauge, total: quotas.length, context: 'Tenants near invoice limit', sample: true, wide: true,
      items: [['Free plans', quotas.filter(([, plan]) => plan === 'Free').length], ['Paid plans', quotas.filter(([, plan]) => plan !== 'Free').length]] },
    { id: 'support', label: 'Support', icon: Headphones, total: ticketCounts.reduce((sum, [, value]) => sum + value, 0), context: 'Open tickets', sample: true, wide: true,
      items: [['High / urgent', (supportCounts.High ?? 0) + (supportCounts.Urgent ?? 0)], ['Medium', supportCounts.Normal ?? 0], ['Low', supportCounts.Low ?? 0]] },
  ]

  return <div className="dashboard-kpis" aria-label="Key figures">{cards.map((card) => <MetricCard key={card.id} metric={card} />)}</div>
}

export function AlertsPanel() {
  const relevantCounts = {
    fta: new Map(fta.items).get('Failed'),
    health: 1, certificates: 1, invoices: 14, tenants: 3,
  }

  return (
    <section className="panel dashboard-panel dashboard-alerts" aria-labelledby="critical-alerts-title">
      <header className="panel-heading">
        <div><h2 id="critical-alerts-title">Critical Alerts</h2><p>{alerts.length} alerts require attention</p></div>
        <span className="dashboard-sample">Sample</span>
      </header>
      {alerts.length ? <ul className="dashboard-alert-list">{alerts.map(({ section, filter, priority, title, detail, overdue }) => (
        <li key={title}>
          <div className="dashboard-alert-text"><strong>{title}</strong><span>{detail}</span></div>
          <span className={'dashboard-severity ' + (priority === 'Critical' ? 'severity-critical' : 'severity-warning')}>{priority}</span>
          <strong className="dashboard-alert-count" aria-label={relevantCounts[section] + ' affected'}>{formatCount(relevantCounts[section])}</strong>
          <Link aria-label={'View details: ' + title} to={sectionPath(section) + '?status=' + encodeURIComponent(filter) + (overdue ? '&overdue=1' : '')}>
            View Details <ChevronRight size={13} aria-hidden="true" />
          </Link>
        </li>
      ))}</ul> : <p className="dashboard-empty">No operational alerts.</p>}
    </section>
  )
}

export function FtaPanel() {
  const total = ftaRows.reduce((sum, [, count]) => sum + count, 0)
  return (
    <section className="panel dashboard-panel" aria-labelledby="fta-overview-title">
      <header className="panel-heading">
        <div><h2 id="fta-overview-title">FTA reporting overview</h2><p>Current snapshot · Sample counts</p></div>
        <Link to={sectionPath('fta')}>View reporting</Link>
      </header>
      <ul className="dashboard-fta-list">
        {ftaRows.map(([name, count]) => (
          <li key={name} className={'dashboard-fta-row fta-' + name.toLowerCase()}>
            <span className="dashboard-fta-status"><span className="dashboard-fta-marker" aria-hidden="true" />{name}</span>
            <strong className="dashboard-fta-count">{formatCount(count)}</strong>
            <div className="dashboard-fta-track" aria-hidden="true"><span style={{ width: ((count / (total || 1)) * 100) + '%' }} /></div>
          </li>
        ))}
      </ul>
      <p className="dashboard-incomplete dashboard-fta-note"><CircleAlert size={14} aria-hidden="true" /><span><strong>{formatCount(fta.warning.count)} delivered invoices</strong> are incomplete until FTA reporting succeeds.</span></p>
    </section>
  )
}

const activityLabels = {
  'sign-in': 'Managed sign-in', 'sign-out': 'Session sign-out', 'step-up': 'Identity confirmation',
  'preview-session': 'Preview session started', 'invitation/setup': 'Invitation setup', 'invitation/accept': 'Invitation accepted',
  'tenant-mutation': 'Tenant operation', 'tenant-read': 'Tenant access', roles: 'Role administration', users: 'User administration',
  account: 'Account operation', audit: 'Audit history access',
}
const activityTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' })

export function RecentActivity({ source, range }) {
  const rows = source.data?.rows.filter(({ action, at }) => action !== 'security-events' && hasValidRange(range) && at &&
    dateKey(new Date(at)) >= range.from && dateKey(new Date(at)) <= range.to,
  ).slice(0, 5) ?? []

  return (
    <section className="panel dashboard-panel dashboard-recent" aria-labelledby="dashboard-activity-title" aria-busy={source.loading || undefined}>
      <header className="panel-heading">
        <div><h2 id="dashboard-activity-title">Recent platform activity</h2><p>Latest events in the selected range</p></div>
        <span className="dashboard-quiet-icon"><Activity size={17} aria-hidden="true" /></span>
      </header>
      {!source.data ? <SourceState source={source} label="Platform activity" />
        : rows.length ? <ul className="dashboard-activity-list">{rows.map(({ id, action, outcome, at, actorRole }) => (
          <li key={id}>
            <span className={'dashboard-activity-dot' + (outcome === 'Failure' ? ' outcome-failed' : '')} aria-hidden="true" />
            <div><strong>{activityLabels[action] ?? 'Platform event'}</strong><small>{actorRole ?? 'Platform'} · {outcome}</small></div>
            <time dateTime={at}>{activityTime.format(new Date(at))}</time>
          </li>
        ))}</ul> : <p className="dashboard-empty">No recent events in this range.</p>}
    </section>
  )
}

