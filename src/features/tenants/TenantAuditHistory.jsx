import { useUserData } from '../users/useUserData.js'

const eventTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' })

function describe(value) {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return value.length ? value.map(describe).join(' · ') : '—'
  if (typeof value === 'object') return Object.entries(value).map(([key, field]) => key + ': ' + describe(field)).join(' · ') || '—'
  return String(value)
}

export function TenantAuditRows({ events, brief = false }) {
  if (!events.length) return <p className="tenant-muted">{brief ? 'No recent activity recorded.' : 'No audit entries recorded for this tenant.'}</p>
  return <ul className="tenant-audit tenant-audit-timeline">{events.map(({ id, action, before, after, reason, actor, actorRole, at, user }) => (
    <li key={id}>
      <div className="tenant-audit-title"><strong>{action}{user ? ' · ' + user : ''}</strong>
        {at && <time dateTime={at}>{eventTime.format(new Date(at))}</time>}
      </div>
      <small>{actor ?? 'Unknown actor'}{actorRole ? ' · ' + actorRole : ''}</small>
      {!brief && reason && <p>{reason}</p>}
      {!brief && (before != null || after != null) && <details>
        <summary>Before and after</summary>
        <dl><div><dt>Before</dt><dd>{describe(before)}</dd></div><div><dt>After</dt><dd>{describe(after)}</dd></div></dl>
      </details>}
    </li>
  ))}</ul>
}

export default function TenantAuditHistory({ tenant, includeUserAudit }) {
  return includeUserAudit ? <CombinedAudit tenant={tenant} /> : <TenantAuditRows events={tenant.audit ?? []} />
}

function CombinedAudit({ tenant }) {
  const { data, error } = useUserData('audit?tenant=' + encodeURIComponent(tenant.id))
  const events = [...(tenant.audit ?? []), ...(Array.isArray(data) ? data : [])].sort((left, right) => right.at.localeCompare(left.at))
  return <>
    {!data && !error && <p className="tenant-muted" role="status">Loading user and permission activity…</p>}
    {error && <p className="tenant-muted" role="status">User and permission activity is unavailable.</p>}
    <TenantAuditRows events={events} />
  </>
}
