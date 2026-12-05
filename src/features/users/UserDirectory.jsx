import { useEffect, useState } from 'react'
import { Eye, Plus } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { billingUrl, tenantCommercial } from '../billing/commercialModel.js'
import { readCommercial } from '../billing/commercialPreview.js'
import { previewSeats } from './previewPeople.js'
import { PageHeader } from '../../components/FoundationUI.jsx'
import { AccessSearch, AccessTabs } from './AccessControls.jsx'
import { userRequest } from './api.js'
import { usePlatformPolicy } from './platformPolicy.js'
import { useUserData } from './useUserData.js'
import { formatTenantDate } from '../tenants/model.js'
import { UserDetail } from './UserDetail.jsx'
import { UserDialog, userDate, userScope } from './UserAdminControls.jsx'
import { isTenantPreview } from '../tenants/tenantFlowData.js'
import TenantPill from '../tenants/TenantPill.jsx'

const tabs = [['users', 'All Users'], ['invitations', 'Invitations']]
const types = ['Platform Super Admin', 'Platform Staff', 'Tenant Admin', 'Tenant User']
const platformRoleNames = ['Super Admin', 'Operations', 'Support', 'Billing', 'Auditor', 'Read-only Auditor']
const tenantRoleNames = ['Tenant Admin', 'Invoice Creator', 'Invoice Approver', 'Accounts Payable', 'Viewer']
const statusOptions = [['Active', 'Active'], ['Invited', 'Pending invitation'], ['Suspended', 'Suspended'], ['Expired', 'Expired']]
const column = (id, label, render) => ({ id, label, render })
export const userDetailUrl = row => '/operations/users/' + encodeURIComponent(row.id) + userScope(row.tenantId)

function InviteUser({ organizations, tenantId, close, saved }) {
  const navigate = useNavigate()
  const { security } = usePlatformPolicy()
  const scope = tenantId ?? ''
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState(false)
  const path = 'users' + userScope(scope)
  const { data, error } = useUserData(path)
  async function submit(event) {
    event.preventDefault()
    if (busy || !data?.capabilities?.invite) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setFailure('')
    try {
      await userRequest(path, { data: { ...values, confirmTenantAdmin: confirmation } })
      saved()
    } catch (problem) {
      if (problem.code === 'CONFIRM_TENANT_ADMIN') setConfirmation(true)
      else if (problem.code === 'USER_EMAIL_EXISTS' && problem.existingUser) {
        navigate(userDetailUrl(problem.existingUser), { state: { message: problem.message } })
      } else setFailure(problem.message)
    } finally { setBusy(false) }
  }

  return <UserDialog className="tenant-invite-dialog" title="Invite User" showClose close={close} busy={busy} error={failure || error} submit={submit} label={confirmation ? 'Invite anyway' : 'Send Invitation'} submitDisabled={!data?.capabilities?.invite}>
    <label>Name<input name="name" required maxLength={120} /></label>
    <label>Email<input name="email" type="email" required maxLength={254} onChange={() => setConfirmation(false)} /></label>
    <label>Scope<input readOnly value={tenantId ? organizations.find(row => row.id === tenantId)?.name ?? tenantId : 'Platform'} /></label>
    <label>Role<select name="role" key={path} required defaultValue="" onChange={() => setConfirmation(false)}><option value="">Select role</option>{(data?.roles ?? []).filter(role => (scope ? tenantRoleNames : platformRoleNames).includes(role.name)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    {!tenantId && <label>Message (optional)<textarea name="message" rows={2} maxLength={1000} /></label>}
    {confirmation && <p className="status-warning" role="alert">This tenant already has a Tenant Admin. Invite anyway?</p>}
    <p className="tenant-muted">The invitation link is valid for {security.inviteHours} {security.inviteHours === 1 ? 'hour' : 'hours'}.</p>
  </UserDialog>
}

function csvCell(value) {
  const text = String(value ?? '')
  return '"' + (/^[\s]*[=+@\-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"'
}

export default function UserDirectory({ tenant, openInvite = false }) {
  const [params, setParams] = useSearchParams()
  const [revision, refresh] = useState(0)
  const [inviting, setInviting] = useState(openInvite)
  const [selectedUser, setSelectedUser] = useState(null)
  const [filters, showFilters] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [exporting, setExporting] = useState(false)
  const [clock, setClock] = useState(Date.now)
  const invitations = !tenant && params.get('view') === 'invitations'
  const view = invitations ? 'invitations' : 'users'
  const query = new URLSearchParams(params)
  query.delete('tab')
  query.delete('audience')
  const endpoint = tenant ? 'users' + userScope(tenant.id, query) : 'directory?' + query
  const { data, error, loading } = useUserData(endpoint, revision, tenant?.id ?? view)
  useEffect(() => {
    const now = Date.now()
    const dates = (data?.rows ?? []).flatMap(row => [
      row.invitationStatus === 'Pending' ? row.inviteExpires : undefined,
      row.expiry ? Date.parse(row.expiry + 'T00:00:00+04:00') : undefined,
    ]).filter(date => date > now)
    if (!dates.length) return
    const timer = setTimeout(() => setClock(Date.now()), Math.min(Math.min(...dates) - now + 50, 2147483647))
    return () => clearTimeout(timer)
  }, [data, clock])
  const rows = (data?.rows ?? []).map(row => ({
    ...row,
    status: row.status !== 'Deactivated' && row.expiry && Date.parse(row.expiry + 'T00:00:00+04:00') <= clock ? 'Expired' : row.status,
    invitationStatus: row.invitationStatus === 'Pending' && row.inviteExpires <= clock ? 'Expired' : row.invitationStatus,
  }))
  const back = tenant ? '/super-admin/tenants/' + encodeURIComponent(tenant.id) + '?' + params : '/operations/users?' + params
  function change(key, value) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'q' })
  }
  const select = (label, key, options) => <label>{label}<select value={params.get(key) ?? ''} onChange={event => change(key, event.target.value)}>
    <option value="">All</option>{options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></label>
  const action = (row, type) => <Link to={userDetailUrl(row)} state={{ directory: back, invitationAction: type }}>{type === 'resend-invitation' ? 'Resend Invite' : 'Revoke'}</Link>
  const eye = column('actions', 'Actions', row => tenant ? <button type="button" className="tenant-row-action" title="View" aria-label={'View ' + row.name} onClick={() => setSelectedUser(row)}><Eye size={15} aria-hidden="true" /></button> : <Link className="tenant-row-action" to={userDetailUrl(row)} title="View" aria-label={'View ' + row.name} state={{ directory: back }}><Eye size={15} aria-hidden="true" /></Link>)
  const role = column('role', tenant ? 'Role' : 'Assigned Role', row => row.role ?? '—')
  const status = column('status', tenant ? 'Status' : 'Account Status', row => <TenantPill value={row.status === 'Invited' ? 'Pending invitation' : row.status === 'Deactivated' ? 'Suspended' : row.status} />)
  const mfa = column('mfa', 'MFA', row => tenant ? <TenantPill value={row.mfa ?? 'Off'} /> : <>{row.mfa ?? 'Off'}{!row.tenantId && row.mfa !== 'On' && <p className="form-error">MFA required</p>}</>)
  const lastLogin = column('lastLogin', 'Last Login', row => tenant ? formatTenantDate(row.lastLogin) : userDate(row.lastLogin))
  const expiry = column('expiry', 'Expiry Date', row => row.expiry || '—')
  const columns = tenant ? [column('name', 'Name'), column('email', 'Email'), role, status, mfa, lastLogin, expiry, { ...eye, className: 'tenant-detail-action-cell' }]
    : invitations ? [
      column('name', 'Invitee'), column('email', 'Email'), column('userType', 'User Type'), role,
      column('invitationStatus', 'Status', row => <TenantPill value={row.invitationStatus} />),
      column('invitedBy', 'Invited By', row => row.invitedBy ?? '—'), column('invitedAt', 'Invited', row => userDate(row.invitedAt)),
      column('inviteExpires', 'Link Expiry', row => userDate(row.inviteExpires)),
      column('actions', 'Actions', row => row.canManageInvitation && ['Pending', 'Expired'].includes(row.invitationStatus)
        ? <div className="tenant-actions">{eye.render(row)}{action(row, 'resend-invitation')}{action(row, 'revoke-invitation')}</div> : eye.render(row)),
    ] : [
      column('name', 'User', row => <>{row.name}<small className="tenant-muted"> {row.email}</small></>),
      column('userId', 'User ID'), column('organizationName', 'Organization', row => row.organizationName ?? 'Platform'),
      column('userType', 'User Type'), role, column('emailVerified', 'Email Verification', row => row.emailVerified ? 'Verified' : 'Unverified'),
      mfa, status, ...(!isTenantPreview() ? [lastLogin, expiry, column('createdAt', 'Created', row => userDate(row.createdAt))] : []), eye,
    ]

  async function exportUsers() {
    if (exporting) return
    setExporting(true)
    setFailure('')
    try {
      const exportQuery = new URLSearchParams(query)
      exportQuery.delete('view')
      if (invitations) exportQuery.delete('status')
      const rows = []
      for (let page = 1; ; page++) {
        exportQuery.set('page', page)
        const result = await userRequest('directory?' + exportQuery)
        rows.push(...result.rows)
        if (page >= result.pages) break
      }
      const table = [['User', 'User ID', 'Email', 'Organization', 'User Type', 'Assigned Role', 'MFA', 'Account Status', 'Last Login', 'Expiry Date', 'Created'],
        ...rows.map(row => [row.name, row.userId, row.email, row.organizationName ?? 'Platform', row.userType, row.role, row.mfa, row.status, row.lastLogin, row.expiry, row.createdAt])]
      const url = URL.createObjectURL(new Blob([table.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'users.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (problem) { setFailure(problem.message) }
    finally { setExporting(false) }
  }

  const previewBilling = tenant && isTenantPreview() ? tenantCommercial(readCommercial(), tenant.id) : null
  const seatLimit = previewBilling?.plan?.users ?? data?.seatLimit
  const seats = previewBilling ? previewSeats(tenant.id) : data?.seatsUsed
  const limitReached = Number.isFinite(seatLimit) && seats >= seatLimit
  const invite = limitReached ? <><button type="button" className="tenant-secondary" disabled>User limit reached ({seats}/{seatLimit})</button><Link to={billingUrl('billing-plans')}>View plans</Link></>
    : data?.capabilities?.invite && <button type="button" className="tenant-primary" onClick={() => setInviting(true)}><Plus size={15} aria-hidden="true" /> {tenant ? 'Invite' : 'Invite User'}</button>
  return <div className={tenant ? 'tenants-view' : 'tenants-view tenant-directory super-tenants'}>
    {tenant ? <div className="phase-tenant-toolbar"><span className="tenant-status tenant-detail-seat-count">Users {seats ?? '—'}/{seatLimit ?? '—'}</span><div className="tenant-actions">{invite}</div></div> :
      <PageHeader title="User Management" actions={<div className="tenant-actions">
        {invite}
        <button type="button" className="tenant-secondary" disabled={!data || exporting} onClick={exportUsers}>Export Users</button>
        <button type="button" className="tenant-secondary" onClick={() => refresh(value => value + 1)}>Refresh</button>
        <button type="button" className="tenant-secondary" aria-expanded={filters} onClick={() => showFilters(value => !value)}>Filter</button>
      </div>} />}
    {!tenant && <AccessTabs label="User management sections" tabs={tabs} active={view} href={value => '?view=' + value} />}
    {notice && <p className="company-success" role="status">{notice}</p>}
    <section className={tenant ? '' : 'panel tenant-list-panel'}>
      <div className="tenant-filters phase-tenant-filters">
        <AccessSearch label="Search users" value={params.get('q') ?? ''} change={value => change('q', value)} />
        {(filters || tenant) && <>
          {!tenant && select('User Type', 'type', types.map(value => [value, value]))}
          {!tenant && select('Organization', 'org', [['platform', 'Platform'], ...(data?.organizations ?? []).map(row => [row.id, row.name])])}
          {select('Status', 'status', invitations ? ['Pending', 'Accepted', 'Expired', 'Revoked'].map(value => [value, value]) : statusOptions)}
        </>}
      </div>
      {(error || failure) && <p className="form-error" role="alert">{error || failure}</p>}
      {!data && !error && <p className="tenant-muted" role="status">Loading users…</p>}
      {data && <div aria-busy={Boolean(loading)}>
        <DataTable className="tenant-table" label={tenant ? 'Tenant users' : invitations ? 'Invitations' : 'All Users'} columns={columns} rows={rows}
          emptyMessage={tenant && !params.get('q') && !params.get('status') ? <div className="tenant-detail-empty"><p>{"No users yet — invite the tenant's first user."}</p>{!limitReached && data.capabilities?.invite && <button type="button" className="tenant-secondary" onClick={() => setInviting(true)}>Invite User</button>}</div> : 'No records yet'} />
        <footer className="tenant-pagination"><span>{data.total} records · Page {data.page} of {data.pages}</span><div>
          <button type="button" disabled={loading || data.page === 1} onClick={() => change('page', data.page - 1)}>Previous</button>
          <button type="button" disabled={loading || data.page === data.pages} onClick={() => change('page', data.page + 1)}>Next</button>
        </div></footer>
      </div>}
    </section>
    {selectedUser && <UserDialog title={selectedUser.name} className="tenant-detail-user-drawer" close={() => setSelectedUser(null)} showClose hideSubmit hideCancel><UserDetail id={selectedUser.id} tenant={tenant.id} embedded /></UserDialog>}
    {inviting && !limitReached && data?.capabilities?.invite && <InviteUser tenantId={tenant?.id} organizations={tenant ? [tenant] : (data?.organizations ?? []).filter(row => row.status !== 'Archived')} close={() => setInviting(false)}
      saved={() => { setInviting(false); setNotice('Invitation issued.'); refresh(value => value + 1) }} />}
  </div>
}
