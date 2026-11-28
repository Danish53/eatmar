import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { formatTenantDate } from '../tenants/model.js'
import { userRequest } from './api.js'
import { useUserData } from './useUserData.js'
import '../../styles/users.css'

const statuses = ['Invited', 'Active', 'Suspended', 'Expired', 'Deactivated']
const actions = {
  profile: 'Edit name', expiry: 'Change expiry date', suspend: 'Suspend user', deactivate: 'Deactivate user',
  reactivate: 'Reactivate user', 'force-logout': 'Force sign-out on all devices',
}
const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' })
const timestamp = (value) => value ? dateTime.format(new Date(value)) : '—'

function UserAudit({ endpoint, revision }) {
  const { data, error } = useUserData(endpoint, revision)
  return (
    <section className="user-audit">
      <h2>User activity audit</h2>
      {error && <p role="alert" className="form-error">{error}</p>}
      {!data && !error && <p className="tenant-muted">Loading audit entries…</p>}
      {data?.length === 0 && <p className="tenant-muted">No user actions recorded yet.</p>}
      {!!data?.length && <ul className="tenant-audit">{data.map(({ id, actor, action, user, at, before, after }) => (
        <li key={id}><strong>{action} · {user}</strong>
          <small>{actor} · {timestamp(at)}</small>
          {before?.expiry !== after?.expiry && <p>Expiry: {formatTenantDate(before?.expiry)} → {formatTenantDate(after?.expiry)}</p>}
          {before?.status !== after?.status && <p>Status: {before?.status ?? '—'} → {after?.status ?? '—'}</p>}
        </li>
      ))}</ul>}
    </section>
  )
}

function InviteForm({ data, cancel, save, saving }) {
  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    save({ ...Object.fromEntries(fields), locations: fields.getAll('locations') })
  }

  return <form className="tenant-form user-editor" onSubmit={submit}>
    <h2>Invite user</h2>
    <p className="tenant-muted">{data.title} · The recipient sets their own password and enrolls in MFA through their expiring invitation.</p>
    <fieldset disabled={saving} className="user-fields">
      <label>Full name<input name="name" required maxLength={120} /></label>
      <label>User ID<input name="userId" required maxLength={64} /></label>
      <label>Email<input name="email" type="email" required maxLength={254} /></label>
      <label>Role<select name="role" required><option value="">Select role</option>{data.roles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Expiry date<input type="date" name="expiry" /></label>
      {!!data.units.length && <label>Tenant or unit<select name="unitId"><option value="">{data.title}</option>{data.units.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
      {data.locations.length > 0 && <fieldset className="user-locations"><legend>Allowed locations</legend>
        {data.locations.map(({ id, name }) => <label className="tenant-check" key={id}><input type="checkbox" name="locations" value={id} />{name}</label>)}
      </fieldset>}
    </fieldset>
    <div className="tenant-actions"><button type="button" onClick={cancel} disabled={saving}>Cancel</button><button className="tenant-primary" disabled={saving}>{saving ? 'Sending…' : 'Send invitation'}</button></div>
  </form>
}

function UserEditor({ user, actorId, capabilities, cancel, save, saving }) {
  const [action, setAction] = useState('')
  const options = [
    ...(user.status !== 'Deactivated' ? ['profile', 'expiry'] : []),
    ...(user.id !== actorId && user.status === 'Active' ? ['suspend'] : []),
    ...(user.status === 'Suspended' ? ['reactivate'] : []),
    ...(user.id !== actorId && user.status !== 'Deactivated' ? ['deactivate'] : []),
    'force-logout',
  ].filter((option) => capabilities.actions.includes(option))

  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    save({ action, reason: fields.get('reason'), expiry: fields.get('expiry') ?? undefined, name: fields.get('name') ?? undefined })
  }

  return <form className="tenant-form user-editor" onSubmit={submit}>
    <h2>Manage {user.name}</h2>
    <p className="tenant-muted">{user.role} · {user.status}</p>
    <label>Action<select value={action} onChange={(event) => setAction(event.target.value)} required disabled={saving}>
      <option value="">Choose action</option>{options.map((value) => <option key={value} value={value}>{actions[value]}</option>)}
    </select></label>
    {action === 'profile' && <label>Full name<input name="name" defaultValue={user.name} required maxLength={120} disabled={saving} /></label>}
    {action === 'expiry' && <label>Expiry date<input type="date" name="expiry" defaultValue={user.expiry} disabled={saving} /></label>}
    {action === 'expiry' && <p className="tenant-muted">Access ends at the start of that date in UAE time. Leave the date blank for ongoing access.</p>}
    {action === 'force-logout' && <p className="tenant-muted">All current sessions for this user will end.</p>}
    {['suspend', 'deactivate', 'reactivate'].includes(action) && <label>Reason<textarea name="reason" required maxLength={500} /></label>}
    {action === 'deactivate' && <p className="tenant-muted">This account will be disabled and its audit history will remain available.</p>}
    <div className="tenant-actions"><button type="button" onClick={cancel} disabled={saving}>Cancel</button><button className="tenant-primary" disabled={saving || !action}>{saving ? 'Saving…' : 'Confirm changes'}</button></div>
  </form>
}

function UserProfile({ id, scope, capabilities, revision, close, terminate, busy }) {
  const { data, error } = useUserData('users/' + encodeURIComponent(id) + scope + (capabilities.sessions ? (scope ? '&' : '?') + 'sessions=1' : ''), revision)
  const [session, setSession] = useState(null)

  return <section className="user-editor">
    <div className="role-detail-header"><h2>User details</h2><button className="tenant-secondary" type="button" onClick={close}>Close</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!data && !error && <p className="tenant-muted" role="status">Loading user details…</p>}
    {data && <>
      <p>{data.user.name} · {data.user.email}</p>
      <p className="tenant-muted">Created {timestamp(data.createdAt)} · MFA {data.user.mfa} · {data.user.status}</p>
      {data.assignments.map(({ role, unitId, permissions }) => <details key={role + ':' + (unitId ?? '')}>
        <summary>{role} · {unitId ? 'Unit scope' : 'Workspace-wide'}</summary>
        <p className="tenant-muted">{permissions.join(', ') || 'No permissions'}</p>
      </details>)}
      {data.sessions && <section className="user-sessions">
        <h3>Active sessions</h3>
        {!data.sessions.length && <p className="tenant-muted">No active sessions.</p>}
        {!!data.sessions.length && <ul>{data.sessions.map((item) => <li key={item.id}>
          <span>{item.device || 'Unknown device'}<small>Last seen {timestamp(item.lastSeen)} · Expires {timestamp(item.expires)}</small></span>
          {capabilities.actions.includes('terminate-session') && <button type="button" className="tenant-secondary" disabled={busy} onClick={() => setSession(item.id)}>Terminate</button>}
        </li>)}</ul>}
        {session && <div className="tenant-actions"><p>Terminate this session?</p><button type="button" disabled={busy} onClick={() => setSession(null)}>Cancel</button>
          <button className="tenant-primary" type="button" disabled={busy} onClick={async () => { if (await terminate(id, session)) setSession(null) }}>Confirm termination</button></div>}
      </section>}
    </>}
  </section>
}

function Expiry({ value, status }) {
  if (!value) return '—'
  const soon = ['Active', 'Invited'].includes(status) && Date.parse(value + 'T00:00:00+04:00') <= Date.now() + 30 * 86_400_000
  return <span className={soon ? 'user-expiring' : undefined}>{formatTenantDate(value)}{soon && <small>Expiring soon</small>}</span>
}

export default function UserManagement({ tenantId = null, compact = false }) {
  const [params, setParams] = useSearchParams()
  const [revision, refresh] = useState(0)
  const [editor, setEditor] = useState(null)
  const [profile, setProfile] = useState(null)
  const [auditOpen, setAuditOpen] = useState(false)
  const [message, setMessage] = useState(null)
  const [saving, setSaving] = useState(false)
  const scope = tenantId ? '?tenant=' + encodeURIComponent(tenantId) : ''
  const query = new URLSearchParams(params)
  query.delete('tab')
  if (tenantId) query.set('tenant', tenantId)
  else query.delete('tenant')
  const { data, error, loading } = useUserData('users?' + query.toString(), revision, tenantId ?? 'platform')

  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: key === 'q' })
  }

  function open(next) {
    setEditor(next)
    setMessage(null)
  }

  async function save(payload) {
    setSaving(true)
    setMessage(null)
    try {
      const endpoint = editor === 'invite' ? 'users' : 'users/' + encodeURIComponent(editor.id)
      await userRequest(endpoint + scope, { data: payload })
      setMessage({ success: editor === 'invite' ? 'Invitation issued.' : 'User change recorded.' })
      setEditor(null)
      refresh((value) => value + 1)
    } catch (failure) {
      setMessage({ error: failure.message })
    } finally {
      setSaving(false)
    }
  }

  async function terminate(id, sessionId) {
    setSaving(true)
    setMessage(null)
    try {
      await userRequest('users/' + encodeURIComponent(id) + scope, { data: { action: 'terminate-session', sessionId } })
      refresh((value) => value + 1)
      setMessage({ success: 'Session terminated.' })
      return true
    } catch (failure) {
      setMessage({ error: failure.message })
      return false
    } finally {
      setSaving(false)
    }
  }

  async function resend(user) {
    setSaving(true)
    setMessage(null)
    try {
      await userRequest('users/' + encodeURIComponent(user.id) + scope, { data: { action: 'resend-invitation' } })
      setMessage({ success: 'Invitation resent.' })
      refresh((value) => value + 1)
    } catch (failure) {
      setMessage({ error: failure.message })
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    { id: 'name', label: 'Name' }, { id: 'userId', label: 'User ID' }, { id: 'email', label: 'Email' },
    { id: 'role', label: 'Role' }, { id: 'tenantName', label: 'Tenant or unit' },
    { id: 'status', label: 'Status', render: ({ status }) => <span className={'tenant-status ' + status.toLowerCase()}>{status}</span> },
    { id: 'mfa', label: 'MFA' },
    { id: 'lastLogin', label: 'Last login', render: ({ lastLogin }) => timestamp(lastLogin) },
    { id: 'expiry', label: 'Expiry date', render: ({ expiry, status }) => <Expiry value={expiry} status={status} /> },
  ]
  if (compact) {
    columns.splice(0, columns.length, columns[0], columns[2], columns[3],
      { id: 'invitation', label: 'Invitation status', render: (user) => user.invitationStatus ?? '\u2014' },
      columns[5], { id: 'invitedAt', label: 'Invitation date', render: (user) => timestamp(user.invitedAt) })
  }
  if (data) columns.push({ id: 'actions', label: 'Action', render: (user) => <div className="tenant-actions">
    <button type="button" className="tenant-secondary user-manage" onClick={() => setProfile(user.id)}>{compact ? 'View user' : 'Details'}</button>
    {data.capabilities.invite && user.status === 'Invited' && <button type="button" className="tenant-secondary user-manage" disabled={saving} onClick={() => resend(user)}>Resend invitation</button>}
    {data.capabilities.actions.some((action) => action !== 'terminate-session') && <button type="button" className="tenant-secondary user-manage" onClick={() => open(user)}>Manage</button>}
  </div> })

  return <div className="user-management">
    {error && <p className="form-error" role="alert">{error}</p>}
    {!data && !error && <p className="tenant-muted" role="status">Loading users…</p>}
    {data && <>
      <div className="user-toolbar">
        <label className="user-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search name, user ID or email" placeholder="Search name, ID or email" value={params.get('q') ?? ''} onChange={(event) => change('q', event.target.value)} /></label>
        <label>Role<select value={params.get('role') ?? ''} onChange={(event) => change('role', event.target.value)}><option value="">All roles</option>{data.roles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Status<select value={params.get('status') ?? ''} onChange={(event) => change('status', event.target.value)}><option value="">All statuses</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        {tenantId && <label>Location<select value={params.get('location') ?? ''} onChange={(event) => change('location', event.target.value)}><option value="">All locations</option>{data.locations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
        <label className="user-expiry-filter"><input type="checkbox" checked={params.get('expiring') === '1'} onChange={(event) => change('expiring', event.target.checked ? '1' : '')} /> Expiring in 30 days</label>
        {data.capabilities.invite && <button type="button" className="tenant-primary" onClick={() => open('invite')}><Plus size={16} aria-hidden="true" /> Invite user</button>}
      </div>
      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'form-error' : 'company-success'}>{message.error || message.success}</p>}
      {data.capabilities.invite && editor === 'invite' && <InviteForm data={data} save={save} saving={saving} cancel={() => open(null)} />}
      {data.capabilities.actions.length > 0 && editor && editor !== 'invite' && <UserEditor key={editor.id} user={editor} actorId={data.actorId} capabilities={data.capabilities} save={save} saving={saving} cancel={() => open(null)} />}
      <div aria-busy={Boolean(loading)}><DataTable className="tenant-table user-table" columns={columns} rows={data.rows} label="User results" emptyMessage="No users match these filters." /></div>
      <footer className="tenant-pagination">
        <span>{data.total} {data.total === 1 ? 'user' : 'users'} · Page {data.page} of {data.pages}</span>
        <div><button type="button" aria-label="Previous page" disabled={loading || data.page <= 1} onClick={() => change('page', data.page - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" aria-label="Next page" disabled={loading || data.page >= data.pages} onClick={() => change('page', data.page + 1)}><ChevronRight size={16} aria-hidden="true" /></button></div>
      </footer>
      {profile && <UserProfile key={profile} id={profile} scope={scope} capabilities={data.capabilities} revision={revision} close={() => setProfile(null)} terminate={terminate} busy={saving} />}
      {data.capabilities.audit && <button className="tenant-link-button" type="button" aria-expanded={auditOpen} onClick={() => setAuditOpen(!auditOpen)}>{auditOpen ? 'Hide user audit' : 'View user audit'}</button>}
      {data.capabilities.audit && auditOpen && <UserAudit endpoint={'audit' + scope} revision={revision} />}
    </>}
  </div>
}





