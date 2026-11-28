import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { userRequest } from '../features/users/api.js'
import { useUserData } from '../features/users/useUserData.js'
import { UserAvatar, UserDialog, UserStatus, userDate, userFormData, userScope } from '../features/users/UserAdminControls.jsx'

const tabs = [['overview', 'Overview'], ['tenant', 'Tenant Access'], ['security', 'Login & Security']]
const labels = {
  status: ['Change User Status', 'Confirm Status Change'],
  'resend-invitation': ['Resend Invitation', 'Resend invitation'], 'revoke-invitation': ['Revoke Invitation', 'Revoke invitation'],
  'force-logout': ['Revoke Active Sessions', 'Revoke all sessions'], 'terminate-session': ['Revoke Session', 'Revoke session'],
}
const statusOptions = { Active: [['suspend', 'Suspended']], Suspended: [['reactivate', 'Active']] }

function Facts({ entries }) {
  return <dl className="tenant-facts">{entries.filter(([, value]) => value != null && value !== '').map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export default function UserDetailPage() {
  const { userId } = useParams()
  const [params] = useSearchParams()
  const tenant = params.get('tenant')
  return <UserDetail key={userId + ':' + tenant} id={userId} tenant={tenant} tab={params.get('tab')} />
}

function UserDetail({ id, tenant, tab }) {
  const { state } = useLocation()
  const [revision, refresh] = useState(0)
  const [dialog, setDialog] = useState(() => ['resend-invitation', 'revoke-invitation'].includes(state?.invitationAction) ? { type: state.invitationAction } : null)
  const [selection, setSelection] = useState('')
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const active = tabs.find(([key]) => key === tab) ?? tabs[0]
  const endpoint = 'users/' + encodeURIComponent(id)
  const { data, error } = useUserData(endpoint + userScope(tenant), revision, id)
  const { data: secured, error: securityError } = useUserData(data?.capabilities.sessions && active[0] === 'security' ? endpoint + userScope(tenant, { sessions: '1' }) : null, revision)
  const user = data?.user
  const capabilities = data?.capabilities
  const options = (statusOptions[user?.status] ?? []).filter(([key]) => capabilities.actions.includes(key) && (key === 'reactivate' || data.actorId !== id))
  const open = (type, sessionId) => { setFailure(''); setSelection(''); setDialog({ type, sessionId }) }
  const invitation = capabilities?.invite && user?.status === 'Invited'

  async function save(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const type = dialog.type
    setBusy(true)
    setFailure('')
    try {
      const values = await userFormData(form)
      await userRequest(endpoint + userScope(tenant), { data: { ...values, action: type === 'status' ? selection : type, sessionId: dialog.sessionId } })
      setDialog(null)
      setNotice('User record updated.')
      refresh((value) => value + 1)
    } catch (problem) {
      setFailure(problem.message)
    } finally {
      setBusy(false)
    }
  }

  function content() {
    if (active[0] === 'overview') return <Facts entries={[
      ['Name', user.name], ['User ID', user.userId], ['Email', user.email], ['Phone', user.phone],
      ['User type', user.userType], ['Organization', user.organizationName ?? 'Platform'], ['Assigned role', user.role],
      ['Account status', <UserStatus status={user.status} />], ['Email verification', user.emailVerified ? 'Verified' : 'Unverified'],
      ['Invitation status', user.invitationStatus], ['Invited by', user.invitedBy], ['Invited', user.invitedAt && userDate(user.invitedAt)],
      ['Invitation expiry', user.inviteExpires && userDate(user.inviteExpires)], ['Created', user.createdAt && userDate(user.createdAt)], ['Last login', user.lastLogin && userDate(user.lastLogin)],
    ]} />
    if (active[0] === 'tenant') return <Facts entries={[
      ['Assigned tenant', user.organizationName], ['Tenant ID', user.tenantId], ['Company type', data.companyType],
      ['Unit', user.tenantName !== user.organizationName && tenant ? user.tenantName : undefined],
      ['Access scope', tenant ? 'Assigned tenant only' : 'Platform'], ['Location access', user.locations?.length ? user.locations.join(', ') : undefined],
    ]} />
    if (!capabilities.sessions) return <p className="tenant-muted">Security details are unavailable to this account.</p>
    if (securityError) return <p className="form-error" role="alert">{securityError}</p>
    if (!secured?.security) return <p className="tenant-muted" role="status">Loading security details...</p>
    return <>
      <Facts entries={[[ 'Last login', user.lastLogin && userDate(user.lastLogin)], ['MFA', user.mfa],
        ['Email verification', user.emailVerified ? 'Verified' : 'Unverified'],
        ['Password last updated', secured.security.passwordUpdatedAt && userDate(secured.security.passwordUpdatedAt)],
        ['Failures in recent history', secured.security.loginHistory.filter(({ outcome }) => outcome === 'Failure').length]]} />
      <section className="user-admin-section"><h3>Recent sign-ins</h3>
        {secured.security.loginHistory.length ? <ul>{secured.security.loginHistory.map(({ at, outcome }, index) => <li key={at + index}>{userDate(at)} · {outcome}</li>)}</ul> : <p className="tenant-muted">No sign-ins recorded.</p>}
      </section>
      <section className="user-admin-section"><header className="role-detail-header"><h3>Active sessions</h3>
        {secured.sessions.length > 0 && capabilities.actions.includes('force-logout') && <button type="button" className="tenant-secondary" onClick={() => open('force-logout')}>Revoke all sessions</button>}
      </header>
        {secured.sessions.length ? <ul>{secured.sessions.map((session) => <li className="user-session-row" key={session.id}>
          <span>{session.device || 'Device unavailable'} · Last seen {userDate(session.lastSeen)}</span>
          {capabilities.actions.includes('terminate-session') && <button type="button" className="tenant-secondary" onClick={() => open('terminate-session', session.id)}>Revoke</button>}
        </li>)}</ul> : <p className="tenant-muted">No active sessions.</p>}
      </section>
    </>
  }

  return <div className="tenants-view tenant-record">
    <Link className="tenant-back" to={state?.directory ?? '/operations/users'}><ArrowLeft size={15} /> Back to users</Link>
    {error && <div><p className="form-error" role="alert">{error}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div>}
    {!user && !error && <p className="tenant-message" role="status">Loading user...</p>}
    {user && <>
      <header className="panel tenant-record-header">
        <div className="tenant-record-title">
          <div className="user-admin-identity"><UserAvatar user={user} /><div><h1>{user.name}</h1><p className="tenant-muted">{user.email}</p></div></div>
          <div className="tenant-actions">
            {options.length > 0 && <button type="button" className="tenant-primary" onClick={() => open('status')}>Change Status</button>}
            {invitation && <button type="button" className="tenant-secondary" onClick={() => open('resend-invitation')}>Resend Invitation</button>}
            {invitation && <button type="button" className="tenant-secondary" onClick={() => open('revoke-invitation')}>Revoke Invitation</button>}
          </div>
        </div>
        <Facts entries={[[ 'User ID', user.userId], ['User type', user.userType], ['Assigned role', user.role], ['Organization', user.organizationName ?? 'Platform'], ['Account status', <UserStatus status={user.status} />]]} />
      </header>
      {notice && <p className="company-success" role="status">{notice}</p>}
      <section className="panel tenant-record-body">
        <nav className="tenant-detail-tabs" aria-label="User detail sections">{tabs.map(([key, label]) => <Link key={key} state={state} to={userScope(tenant, { tab: key })} aria-current={active[0] === key ? 'page' : undefined}>{label}</Link>)}</nav>
        <div className="tenant-record-content"><h2>{active[1]}</h2>{content()}</div>
      </section>
      {dialog && (!dialog.type.endsWith('-invitation') || invitation) && <UserDialog title={labels[dialog.type][0]} busy={busy} error={failure} submit={save} close={() => setDialog(null)} label={labels[dialog.type][1]}>
        <p className="tenant-muted">{user.name} · {user.email}</p>
        {dialog.type === 'status' && <>
          <div className="status-current">Current status <UserStatus status={user.status} /></div>
          <label>New status<select required value={selection} onChange={(event) => setSelection(event.target.value)}><option value="">Select status</option>{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          {['suspend', 'deactivate'].includes(selection) && <p className="status-warning">This user will lose access and their current sessions will end.</p>}
        </>}
        {dialog.type === 'resend-invitation' && <p className="tenant-muted">A new link will replace the previous invitation link.</p>}
        {dialog.type === 'revoke-invitation' && <p className="status-warning">The invitation link will become unusable. The user record will remain available.</p>}
        {(tenant || ['status', 'revoke-invitation'].includes(dialog.type)) && <label>Reason<textarea name="reason" rows={3} maxLength={500} required placeholder="Explain why this action is needed" /></label>}
      </UserDialog>}
    </>}
  </div>
}
