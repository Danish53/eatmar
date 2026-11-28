import { useId, useRef, useState } from 'react'
import { EllipsisVertical, Plus, Search } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { userRequest } from './api.js'
import { useUserData } from './useUserData.js'
import { UserAvatar, UserDialog, UserStatus, userDate, userFormData, userScope } from './UserAdminControls.jsx'

const views = [['users', 'All Users'], ['invitations', 'Invitations']]
const types = ['Platform Super Admin', 'Platform Staff', 'Tenant Admin', 'Tenant User']
const statuses = [['Active', 'Active'], ['Invited', 'Pending invitation'], ['Suspended', 'Suspended'], ['Deactivated', 'Inactive'], ['Expired', 'Expired']]

function InviteUser({ organizations, close, created }) {
  const [type, setType] = useState('Platform Staff')
  const [tenant, setTenant] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const tenantUser = type.startsWith('Tenant')
  const target = tenantUser ? tenant : ''
  const scope = userScope(target)
  const { data, error } = useUserData(tenantUser && !target ? null : 'users' + scope)
  const roles = (data?.roles ?? []).filter(({ id }) => type === 'Platform Super Admin' ? id === 'Super Admin' :
    type === 'Tenant Admin' ? id === 'Tenant Admin' : !['Super Admin', 'Tenant Admin'].includes(id))

  async function submit(event) {
    event.preventDefault()
    if (busy || !data?.capabilities?.invite) return
    const form = event.currentTarget
    setFailure('')
    setBusy(true)
    try {
      await userRequest('users' + scope, { data: await userFormData(form) })
      created()
    } catch (problem) {
      setFailure(problem.message)
    } finally {
      setBusy(false)
    }
  }

  return <UserDialog className="user-invite-dialog" title="Invite User" close={close} busy={busy} error={failure || error} submit={submit} label="Send Invitation">
    <p className="tenant-muted">The recipient sets their password and enrolls in MFA through an expiring invitation link.</p>
    <div className="user-admin-grid invite-fields">
      <label>Full name<input name="name" required maxLength={120} /></label>
      <label>Email<input name="email" type="email" required maxLength={254} /></label>
      <label>Phone<input name="phone" type="tel" maxLength={24} /></label>
      <label>User type<select value={type} onChange={(event) => { setType(event.target.value); setTenant(''); setFailure('') }}>{types.map((value) => <option key={value}>{value}</option>)}</select></label>
      {tenantUser && <label>Tenant<select required value={tenant} onChange={(event) => setTenant(event.target.value)}><option value="">Select tenant</option>{organizations.filter(({ status }) => status !== 'Archived').map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
      <label>Assigned role<select key={type + target} name="role" required disabled={(tenantUser && !target) || !data?.capabilities?.invite}><option value="">Select role</option>{roles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    {tenantUser && target && data?.capabilities?.invite && <label>Reason for tenant access<textarea name="reason" rows={2} required maxLength={500} /></label>}
    {tenantUser && target && data && !data.capabilities?.invite && <p className="tenant-muted">Sign in with a managed platform Super Admin account to invite users to this tenant.</p>}
  </UserDialog>
}

function UserActionMenu({ name, count, children }) {
  const id = useId()
  const menu = useRef(null)

  function position(event) {
    const { right, top, bottom } = event.currentTarget.getBoundingClientRect()
    const height = count * 34 + 10
    const y = window.innerHeight - bottom >= height + 4 ? bottom + 4 : Math.max(8, top - height - 4)
    menu.current.style.setProperty('--menu-top', y + 'px')
    menu.current.style.setProperty('--menu-right', Math.max(8, window.innerWidth - right) + 'px')
  }

  return <>
    <button type="button" className="tenant-row-menu-button" popoverTarget={id} onClick={position} aria-label={'Actions for ' + name}>
      <EllipsisVertical size={16} aria-hidden="true" />
    </button>
    <div id={id} ref={menu} popover="auto" className="tenant-row-menu user-row-menu" onClick={(event) => {
      if (event.target.closest('a, button')) menu.current.hidePopover()
    }}>
      {children}
    </div>
  </>
}

function UserRowAction({ action, close, saved }) {
  const { user, type } = action
  const editing = type === 'profile'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      await userRequest('users/' + encodeURIComponent(user.id) + userScope(user.tenantId), {
        data: { ...fields, action: type },
      })
      saved(editing ? 'User information updated.' : 'User deactivated.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <UserDialog title={editing ? 'Edit User' : 'Deactivate User'} busy={busy} error={error} close={close} submit={submit} label={editing ? 'Save Changes' : 'Deactivate User'}>
    <p className="tenant-muted">{user.name} · {user.email}</p>
    {editing ? <>
      <label>Full name<input name="name" defaultValue={user.name} maxLength={120} required /></label>
      <label>Phone<input name="phone" type="tel" defaultValue={user.phone ?? ''} maxLength={24} /></label>
    </> : <p className="status-warning">This account will become inactive and its sessions will end. Its audit history will remain available.</p>}
    {(!editing || user.tenantId) && <label>Reason<textarea name="reason" rows={3} maxLength={500} required /></label>}
  </UserDialog>
}

export default function UserDirectory() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [revision, refresh] = useState(0)
  const [inviting, setInviting] = useState(false)
  const [rowAction, setRowAction] = useState(null)
  const [notice, setNotice] = useState('')
  const view = views.some(([id]) => id === params.get('view')) ? params.get('view') : 'users'
  const { data, error, loading } = useUserData('directory?' + params, revision, view)
  const invitations = view === 'invitations'
  const href = (row) => '/operations/users/' + encodeURIComponent(row.id) + userScope(row.tenantId)
  const change = (key, value) => {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (key === 'view') next.delete('status')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'q' })
  }
  const select = (label, key, options) => <label>{label}<select value={params.get(key) ?? ''} onChange={(event) => change(key, event.target.value)}><option value="">All</option>{options.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>
  const columns = [
    { id: 'name', label: 'User', render: (row) => <div className="user-admin-identity"><UserAvatar user={row} /><div><Link to={href(row)} state={{ directory: '/operations/users?' + params }}>{row.name}</Link><small>{row.email}</small></div></div> },
    ...(!invitations ? [{ id: 'userId', label: 'User ID' }] : []),
    { id: 'organization', label: 'Organization', render: (row) => row.organizationName ?? 'Platform' },
    ...(!invitations ? [{ id: 'userType', label: 'User Type' }] : []),
    { id: 'role', label: 'Assigned Role' },
    ...(invitations ? [
      { id: 'invitationStatus', label: 'Invitation Status' }, { id: 'invitedBy', label: 'Invited By' },
      { id: 'invitedAt', label: 'Invited', render: (row) => userDate(row.invitedAt) },
      { id: 'inviteExpires', label: 'Link Expiry', render: (row) => userDate(row.inviteExpires) },
    ] : [
      { id: 'emailVerified', label: 'Email Verification', render: (row) => row.emailVerified ? 'Verified' : 'Unverified' },
      { id: 'status', label: 'Account Status', render: (row) => <UserStatus status={row.status} /> },
      { id: 'lastLogin', label: 'Last Login', render: (row) => userDate(row.lastLogin) },
      { id: 'createdAt', label: 'Created', render: (row) => userDate(row.createdAt) },
    ]),
    { id: 'actions', label: 'Actions', render: (row) => <UserActionMenu name={row.name} count={invitations ? (row.canManageInvitation && row.status === 'Invited' ? 3 : 1) : 1 + Number(row.canEdit) + Number(row.canDelete)}>
      <Link to={href(row)} state={{ directory: '/operations/users?' + params }}>View</Link>
      {!invitations && row.canEdit && <button type="button" onClick={() => setRowAction({ user: row, type: 'profile' })}>Edit</button>}
      {!invitations && row.canDelete && <button type="button" className="user-delete-action" onClick={() => setRowAction({ user: row, type: 'deactivate' })}>Deactivate</button>}
      {invitations && row.canManageInvitation && row.status === 'Invited' && <>
        <Link to={href(row)} state={{ directory: '/operations/users?' + params, invitationAction: 'resend-invitation' }}>Resend</Link>
        <Link to={href(row)} state={{ directory: '/operations/users?' + params, invitationAction: 'revoke-invitation' }}>Revoke</Link>
      </>}
    </UserActionMenu> },
  ]

  return <div className="tenants-view user-directory">
    <header className="page-heading">
      <div><h1>User Management</h1><p>Manage platform users, tenant administrators, access permissions and invitations.</p></div>
      {data?.capabilities.invite && <button type="button" className="tenant-primary" onClick={() => setInviting(true)}><Plus size={16} aria-hidden="true" /> Invite User</button>}
    </header>
    {data && <dl className="tenant-record-metrics user-directory-metrics">{[['total', 'Total Users'], ['active', 'Active Users'], ['pending', 'Pending Invitations'], ['suspended', 'Suspended Users']].map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{data.summary[key]}</dd></div>)}</dl>}
    <nav className="tenant-detail-tabs user-directory-tabs" aria-label="User management sections">{views.map(([id, label]) => <button type="button" key={id} aria-current={view === id ? 'page' : undefined} onClick={() => change('view', id)}>{label}</button>)}</nav>
    {notice && <p className="company-success" role="status">{notice}</p>}
    <section className="panel tenant-section user-management">
      <div className="user-toolbar">
        <label className="user-search"><Search size={16} /><input type="search" aria-label="Search users" placeholder="Search name, email, ID or tenant" value={params.get('q') ?? ''} onChange={(event) => change('q', event.target.value)} /></label>
        {select('User type', 'type', types.map((value) => [value, value]))}
        {select('Organization', 'org', [['platform', 'Platform'], ...(data?.organizations ?? []).map(({ id, name }) => [id, name])])}
        {select('Role', 'role', (data?.roles ?? []).map((role) => [role, role]))}
        {select(invitations ? 'Invitation status' : 'Account status', 'status', invitations ? ['Pending', 'Accepted', 'Expired', 'Revoked'].map((value) => [value, value]) : statuses)}
        {!invitations && select('Email verification', 'verified', [['yes', 'Verified'], ['no', 'Unverified']])}
      </div>
      {error && <div><p className="form-error" role="alert">{error}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div>}
      {!data && !error && <p className="tenant-muted" role="status">Loading users...</p>}
      {data && <div aria-busy={Boolean(loading)}>
        <DataTable className="tenant-table user-directory-table" label={invitations ? 'Invitations' : 'User directory'} columns={columns} rows={data.rows} onRowClick={(row) => navigate(href(row), { state: { directory: '/operations/users?' + params } })} emptyMessage={invitations ? 'No invitations match these filters.' : 'No users match these filters.'} />
        <footer className="tenant-pagination"><span>{data.total} results · Page {data.page} of {data.pages}</span><div className="tenant-page-controls">
          <button type="button" disabled={loading || data.page === 1} onClick={() => change('page', data.page - 1)}>Previous</button>
          <button type="button" disabled={loading || data.page === data.pages} onClick={() => change('page', data.page + 1)}>Next</button>
        </div></footer>
      </div>}
    </section>
    {rowAction && <UserRowAction action={rowAction} close={() => setRowAction(null)} saved={(message) => { setRowAction(null); setNotice(message); refresh((value) => value + 1) }} />}
    {inviting && <InviteUser organizations={data?.organizations ?? []} close={() => setInviting(false)} created={() => { setInviting(false); setNotice('User created and invitation issued.'); refresh((value) => value + 1) }} />}
  </div>
}
