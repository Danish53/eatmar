import { useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import AuditTable from './AuditTable.jsx'
import { AccessTabs } from './AccessControls.jsx'
import { PageHeader } from '../../components/FoundationUI.jsx'
import { userRequest } from './api.js'
import { useUserData } from './useUserData.js'
import TenantPill from '../tenants/TenantPill.jsx'
import { UserDialog, userDate, userFormData, userScope } from './UserAdminControls.jsx'

import '../../styles/users.css'

const tabs = [['overview', 'Overview'], ['tenant', 'Tenant Access'], ['permissions', 'Roles & Permissions'], ['security', 'Login & Security'], ['activity', 'Activity']]
const labels = {
  status: ['Change User Status', 'Confirm Status Change'], assignment: ['Assign role', 'Save assignment'],
  'resend-invitation': ['Resend Invitation', 'Resend invitation'], 'revoke-invitation': ['Revoke Invitation', 'Revoke invitation'],
}
const statusOptions = { Active: [['suspend', 'Suspended'], ['deactivate', 'Deactivated']], Suspended: [['reactivate', 'Active'], ['deactivate', 'Deactivated']] }

function Facts({ entries }) {
  return <dl className="tenant-facts">{entries.filter(([, value]) => value != null && value !== '').map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export function UserDetail({ id, tenant, tab, embedded = false }) {
  const [drawerTab, setDrawerTab] = useState('overview')
  const { state } = useLocation()
  const [revision, refresh] = useState(0)
  const [dialog, setDialog] = useState(() => ['resend-invitation', 'revoke-invitation'].includes(state?.invitationAction) ? { type: state.invitationAction } : null)
  const [selection, setSelection] = useState('')
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const active = tabs.find(([key]) => key === (embedded ? drawerTab : tab)) ?? tabs[0]
  const endpoint = 'users/' + encodeURIComponent(id)
  const { data, error } = useUserData(endpoint + userScope(tenant), revision, id)
  const user = data?.user
  const capabilities = data?.capabilities
  const options = (statusOptions[user?.status] ?? []).filter(([key]) => capabilities?.actions?.includes(key) && (key === 'reactivate' || data.actorId !== id))
  const open = type => { setFailure(''); setSelection(''); setDialog({ type }) }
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
      if (type === 'assignment') {
        await userRequest('roles/' + encodeURIComponent(values.role) + userScope(tenant), { data: { action: 'replace', userId: id, reason: values.reason } })
      } else {
        await userRequest(endpoint + userScope(tenant), { data: { ...values, action: type === 'status' ? selection : type } })
      }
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
    if (active[0] === 'activity') return <AuditTable rows={(data.activity ?? []).slice(0, 10)} label="User activity" emptyMessage="No records yet" />
    if (active[0] === 'overview') return <Facts entries={[
      ['User ID', user.userId ?? '—'], ['Name', user.name], ['Email', user.email], ['User Type', user.userType], ['Organization', user.organizationName ?? 'Platform'],
      ['Assigned Role', user.role ?? '—'], ['Email Verification', user.emailVerified ? 'Verified' : 'Unverified'],
      ['MFA', user.mfa ?? 'Off'], ['Account Status', <TenantPill value={user.status === 'Invited' ? 'Pending invitation' : user.status} />],
      ['Last Login', userDate(user.lastLogin)], ['Expiry Date', user.expiry || '—'], ['Created', userDate(user.createdAt)], ['Invited By', user.invitedBy ?? '—'],
    ]} />
    if (active[0] === 'tenant') return <>
      <Facts entries={[[ 'Access scope', tenant ? 'Assigned tenant only' : 'Platform' ], ...(tenant ? [['Tenant', user.organizationName ?? user.tenantName], ['Tenant ID', tenant]] : [])]} />
      {tenant && <DataTable className="tenant-table" label="Tenant assignments" emptyMessage="No records yet" rows={data.acrossTenants ?? []} columns={[
        { id: 'tenant', label: 'Tenant' }, { id: 'tenantId', label: 'Tenant ID' },
        { id: 'role', label: 'Role', render: row => row.roles.join(', ') || '—' },
      ]} />}
    </>
    if (active[0] === 'security') return <>
      <Facts entries={[[ 'MFA', user.mfa ?? 'Off' ], ['MFA setup', user.mfa === 'On' ? 'Configured' : 'Pending'],
        ['Last Login', userDate(user.lastLogin)], ['Expiry Date', user.expiry || '—']]} />
      <h3>Login history</h3>
      {data.loginHistory === null ? <p>Login history requires security access.</p> : data.loginHistory?.length ? <ul>{data.loginHistory.slice(0, 5).map((entry, index) => <li key={entry.at + index}>{userDate(entry.at)} · {entry.outcome}</li>)}</ul> : <p>No logins yet.</p>}
    </>
    const roles = [...new Set((data.assignments ?? []).map(item => item.role).filter(Boolean))]
    return <div className="user-permissions-layout">
      <section className="panel tenant-record-content user-permissions-card">
        <h3>Assigned roles</h3>
      {Number.isInteger(data.rolePermissionCount) && <p className="tenant-muted">{data.rolePermissionCount} permissions</p>}
        <p>{roles.join(', ') || 'No role assigned.'}</p>
        {capabilities?.assign && <Link to="/operations/roles">Manage permissions</Link>}
      </section>
      <section className="panel tenant-record-content user-permissions-card">
        <h3>Effective permissions</h3>
        {data.effective?.length > 0 && <p className="tenant-muted">{data.effective.flatMap(group => group.items).filter(item => item.granted).length} of {data.effective.flatMap(group => group.items).length} effective permissions</p>}
        {user.status === 'Invited' && !user.tenantId && <p className="status-warning">MFA required. Access begins after the invitation is accepted and MFA is set up.</p>}
        {!data.effective?.length && <p className="tenant-muted">{data.effective ? 'No records yet' : 'Effective permissions are unavailable.'}</p>}
        {data.effective?.map(({ name, items }) => <details className="user-permission-module" key={name}>
          <summary>
            <strong>{name}</strong>
            <span className="tenant-muted">{items.filter(item => item.granted).length} of {items.length} effective{items.some(item=>item.assigned && !item.granted) ? ' · '+items.filter(item=>item.assigned).length+' role grants' : ''}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <DataTable className="tenant-table" label={name + ' permissions'} rows={items} rowKey={item => item.code} emptyMessage="No records yet" columns={[
            { id: 'label', label: 'Permission', render: item => <>{item.label}{item.reason && <p className="tenant-muted">{item.reason}</p>}</> },
            { id: 'status', label: 'Status', render: item => <TenantPill value={item.granted ? 'Granted' : 'Denied'} /> },
          ]} />
        </details>)}
      </section>
    </div>
  }

  if (embedded) return <div className="tenant-detail-user-content">
    {error && <div><p className="form-error" role="alert">{error}</p><button type="button" className="tenant-secondary" onClick={() => refresh(value => value + 1)}>Retry</button></div>}
    {!user && !error && <p className="tenant-muted" role="status">Loading user…</p>}
    {user && <><nav aria-label="User detail sections" className="tenant-detail-user-tabs">{tabs.map(([key, label]) => <button type="button" key={key} aria-current={active[0] === key ? 'page' : undefined} onClick={() => setDrawerTab(key)}>{label}</button>)}</nav>
      <section aria-label={active[1]}>{content()}</section></>}
  </div>

  return <div className="tenants-view tenant-record tenant-directory super-tenants">
    <Link className="tenant-back" to={state?.directory ?? '/operations/users'}><ArrowLeft size={15} /> Back to users</Link>
    {state?.message && <p className="status-warning" role="status">{state.message}</p>}
    {error && <div><p className="form-error" role="alert">{error}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div>}
    {!user && !error && <p className="tenant-message" role="status">Loading user...</p>}
    {user && <>
      <PageHeader title={user.name} actions={<div className="tenant-actions">
        {options.length > 0 && <button type="button" className="tenant-primary" onClick={() => open('status')}>Change Status</button>}
        {capabilities.assign && data.actorId !== id && <button type="button" className="tenant-secondary" onClick={() => open('assignment')}>Assign role</button>}
        {invitation && <button type="button" className="tenant-secondary" onClick={() => open('resend-invitation')}>Resend Invitation</button>}
        {invitation && <button type="button" className="tenant-secondary" onClick={() => open('revoke-invitation')}>Revoke Invitation</button>}
      </div>} />
      {notice && <p className="company-success" role="status">{notice}</p>}
      <section className="panel tenant-record-body">
        <AccessTabs label="User detail sections" tabs={tabs} active={active[0]} href={key => userScope(tenant, { tab: key })} />
        <div className="tenant-record-content"><h2>{active[1]}</h2>{content()}</div>
      </section>
      {dialog && (!dialog.type.endsWith('-invitation') || invitation) && <UserDialog title={labels[dialog.type][0]} busy={busy} error={failure} submit={save} close={() => setDialog(null)} label={labels[dialog.type][1]}>
        <p className="tenant-muted">{user.name} · {user.email}</p>
        {dialog.type === 'assignment' && <label>Role<select name="role" required defaultValue=""><option value="">Select role</option>{data.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>}
        {dialog.type === 'status' && <>
          <div className="status-current">Current status <TenantPill value={user.status} /></div>
          <label>New status<select required value={selection} onChange={(event) => setSelection(event.target.value)}><option value="">Select status</option>{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          {['suspend', 'deactivate'].includes(selection) && <p className="status-warning">This user will lose access and their current sessions will end.</p>}
        </>}
        {dialog.type === 'resend-invitation' && <p className="tenant-muted">A new link will replace the previous invitation link.</p>}
        {dialog.type === 'revoke-invitation' && <p className="status-warning">The invitation link will become unusable. The user record will remain available.</p>}
        {(tenant || ['status', 'revoke-invitation', 'resend-invitation', 'assignment'].includes(dialog.type)) && <label>Reason<textarea name="reason" rows={3} maxLength={500} required placeholder="Explain why this action is needed" /></label>}
      </UserDialog>}
    </>}
  </div>
}

