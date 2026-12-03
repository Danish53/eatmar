import { useState } from 'react'
import { ArrowLeft, Eye, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import AuditTable from '../features/users/AuditTable.jsx'
import DataTable from '../components/DataTable.jsx'
import { PageHeader } from '../components/FoundationUI.jsx'
import { AccessSearch, AccessTabs } from '../features/users/AccessControls.jsx'
import { userRequest } from '../features/users/api.js'
import { useUserData } from '../features/users/useUserData.js'
import { UserDialog, userDate, userScope } from '../features/users/UserAdminControls.jsx'
import PermissionAccordion from '../features/users/PermissionAccordion.jsx'
import PreviewRoleEditor from '../features/users/PreviewRoleEditor.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import '../styles/roles.css'
import '../styles/tenantDirectory.css'

const scopes = [['platform', 'Platform Roles'], ['tenant', 'Tenant Roles']]
const details = [['overview', 'Overview'], ['permissions', 'Permissions'], ['users', 'Assigned Users']]
const searchable = (query, ...values) => values.some(value => String(value ?? '').toLowerCase().includes(query.trim().toLowerCase()))
const column = (id, label, render) => ({ id, label, render })

function AssignedUsers({ role, actorId, canRemove, remove }) {
  const [query, setQuery] = useState('')
  const rows = role.assignments.map(row => ({ ...row, id: row.userId + ':' + (row.unitId ?? '') }))
    .filter(row => searchable(query, row.userName, row.email, row.organization, row.unitName))
  return <>
    <AccessSearch label="Search users" value={query} change={setQuery} />
    <DataTable label="Assigned users" className="tenant-table" rows={rows} emptyMessage="No records yet" columns={[
      column('userName', 'User'), column('email', 'Email'), column('organization', 'Organization'),
      column('role', 'Role', () => role.name),
      column('status', 'Status', row => <TenantPill value={row.status === 'Invited' ? 'Pending invitation' : row.status} />),
      column('mfa', 'MFA', row => row.mfa ?? 'Off'),
      column('actions', 'Actions', row => canRemove && row.userId !== actorId && <button type="button" className="tenant-link-button" onClick={() => remove(row)}>Remove from role</button>),
    ]} />
  </>
}

export default function RolesPage() {
  const [params, setParams] = useSearchParams()
  const [revision, refresh] = useState(0)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [confirmation, confirm] = useState(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const scope = params.get('scope') === 'tenant' ? 'tenant' : 'platform'
  const selectedTenant = params.get('tenant')
  const mode = params.get('mode')
  const tab = details.find(([key]) => key === params.get('tab'))?.[0] ?? 'overview'
  const workspaces = useUserData(scope === 'tenant' || mode ? 'directory?audience=tenant' : null).data?.organizations ?? []
  const tenant = scope === 'tenant' ? selectedTenant || workspaces[0]?.id || null : null
  const endpoint = 'roles' + userScope(tenant)
  const { data, error } = useUserData(scope === 'tenant' && !tenant ? null : endpoint, revision)
  const role = data?.roles.find(item => item.id === params.get('role'))
  const capabilities = data?.capabilities ?? {}
  const editing = mode === 'create' && capabilities.create || mode === 'copy' && role && capabilities.create || mode === 'edit' && role && !role.standard && capabilities.edit
  const href = values => '?' + new URLSearchParams({ scope, ...(tenant ? { tenant } : {}), ...values })
  const rolePath = (item, extra) => href({ role: item.id, ...extra })
  const list = () => setParams({ scope, ...(tenant ? { tenant } : {}) })
  const filtered = (data?.roles ?? []).filter(item => searchable(query, item.name, item.description) &&
    (!type || type === (item.standard ? 'System' : 'Custom')) && (!status || item.status === status))
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page')) || 1)))
  function goToPage(value) {
    const next = new URLSearchParams(params)
    if (value > 1) next.set('page', value)
    else next.delete('page')
    setParams(next)
  }
  function edit(action, item) {
    setFailure('')
    setParams({ scope, ...(tenant ? { tenant } : {}), ...(item ? { role: item.id } : {}), mode: action })
  }

  async function saveRole(draft) {
    try {
      const id = mode === 'edit' ? role.id : null
      await userRequest('roles' + (id ? '/' + encodeURIComponent(id) : '') + userScope(draft.scope === 'tenant' ? draft.tenant : null), {
        data: { name: draft.name, description: draft.description, permissions: draft.permissions, copy: mode === 'copy', reason: draft.reason },
      })
      refresh(value => value + 1)
      setParams({ scope: draft.scope, ...(draft.scope === 'tenant' ? { tenant: draft.tenant } : {}) })
    } catch (error) { return error.message }
  }

  async function submitChange(event) {
    event.preventDefault()
    if (busy) return
    const reason = new FormData(event.currentTarget).get('reason')?.trim()
    if (!reason) return
    setBusy(true)
    setFailure('')
    try {
      await userRequest('roles/' + encodeURIComponent(role.id) + userScope(tenant), {
        data: { action: confirmation.action, reason, userId: confirmation.row?.userId, unitId: confirmation.row?.unitId },
      })
      if (confirmation.action === 'delete') list()
      confirm(null)
      refresh(value => value + 1)
    } catch (error) { setFailure(error.message) }
    finally { setBusy(false) }
  }

  const open = (action, row) => { setFailure(''); confirm({ action, row }) }
  const columns = [
    column('name', 'Role'), column('type', 'Type', item => item.standard ? 'System' : 'Custom'),
    column('permissions', 'Permissions', item => item.permissions.length),
    column('users', 'Assigned users', item => new Set(item.assignments.map(row => row.userId)).size),
    column('status', 'Status', item => <TenantPill value={item.status ?? 'Active'} />),
    column('updatedAt', 'Last updated', item => userDate(item.updatedAt ?? item.createdAt)),
    column('actions', 'Actions', item => <Link className="tenant-row-action" to={rolePath(item)} title="View" aria-label={'View ' + item.name}><Eye size={15} aria-hidden="true" /></Link>),
  ]
  return <div className="tenants-view super-tenants tenant-directory">
    {editing ? <PreviewRoleEditor key={mode + ':' + (role?.id ?? scope)} initial={{
      id: mode === 'edit' ? role.id : null, scope, tenant: tenant ?? '', name: mode === 'copy' ? role.name + ' Copy' : mode === 'edit' ? role.name : '',
      description: mode === 'create' ? '' : role?.description ?? '', permissions: mode === 'create' ? [] : [...(role?.permissions ?? [])],
    }} catalog={data.catalog} workspaces={workspaces} onSave={saveRole} onCancel={list} title={mode === 'copy' ? 'Copy Role' : undefined} /> : role ? <>
      <Link className="tenant-back" to={href({})}><ArrowLeft size={15} /> Back to roles</Link>
      <PageHeader title={role.name} actions={<div className="tenant-actions">
        {!role.standard && !role.assignments.length && capabilities.delete && <button type="button" className="tenant-secondary" onClick={()=>open('delete')}>Delete Role</button>}
        {capabilities.create && <button type="button" className="tenant-primary" onClick={() => edit('copy', role)}>Copy Role</button>}
        {!role.standard && capabilities.edit && <>
          <button type="button" className="tenant-secondary" onClick={() => edit('edit', role)}>Edit Role</button>
          <button type="button" className="tenant-secondary" onClick={() => open(role.status === 'Active' ? 'deactivate' : 'activate')}>{role.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
        </>}
      </div>} />
      <section className="panel tenant-record-body">
        <AccessTabs label="Role details" tabs={details} active={tab} href={id => rolePath(role, { tab: id })} />
        <div className="tenant-record-content">
          {tab === 'overview' && <>
            <dl className="tenant-facts">{[
              ['Name', role.name], ['Description', role.description], ['Role type', role.standard ? 'System' : 'Custom'], ['Scope', data.title],
              ['Permissions count', role.permissions.length], ['Status', <TenantPill value={role.status} />], ['Created', userDate(role.createdAt)],
              ['Last updated', userDate(role.updatedAt ?? role.createdAt)], ['Assigned users', new Set(role.assignments.map(row => row.userId)).size],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || value === 0 ? value : '—'}</dd></div>)}</dl>
            {role.name === 'Super Admin' && <p className="status-warning">At least one Active Super Admin must remain.</p>}
            {role.standard && <p className="tenant-muted">This is a system role. To customize it, copy it and edit the copy — the original remains unchanged.</p>}
            <h2>Recent changes</h2>
            <AuditTable scope="role" label="Recent changes" rows={(role.recentChanges ?? []).slice(0, 5)} emptyMessage="No changes yet." />
          </>}
          {tab === 'permissions' && <PermissionAccordion key={role.id} selected={role.permissions} catalog={data.catalog} />}
          {tab === 'users' && <AssignedUsers key={role.id} role={role} actorId={data.actorId} canRemove={capabilities.assign && !(role.name === 'Super Admin' && role.assignments.filter(row => row.status === 'Active').length <= 1)} remove={row => open('unassign', row)} />}
        </div>
      </section>
    </> : <>
      <PageHeader title="Roles & Permissions" actions={capabilities.create && <button type="button" className="tenant-primary" onClick={() => edit('create')}><Plus size={15} /> Create Role</button>} />
      <AccessTabs label="Role scopes" tabs={scopes} active={scope} href={value => '?' + new URLSearchParams({ scope: value })} />
      <section className="panel tenant-list-panel">
        <div className="tenant-filters phase-tenant-filters">
          <AccessSearch label="Search roles" value={query} change={value => { setQuery(value); goToPage(1) }} />
          {scope === 'tenant' && <label>Tenant<select value={tenant ?? ''} onChange={event => setParams({ scope, tenant: event.target.value })}><option value="">Choose a tenant</option>{workspaces.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
          <label>Type<select value={type} onChange={event => { setType(event.target.value); goToPage(1) }}><option value="">All types</option><option>System</option><option>Custom</option></select></label>
          <label>Status<select value={status} onChange={event => { setStatus(event.target.value); goToPage(1) }}><option value="">All</option><option>Active</option><option>Inactive</option></select></label>
        </div>
        {error ? <p className="form-error" role="alert">{error}</p> : <DataTable className="tenant-table" label="Roles" rows={filtered.slice((page - 1) * 10, page * 10)} columns={columns} emptyMessage="No records yet" />}
        {data && <footer className="tenant-pagination"><span>{filtered.length} records · Page {page} of {pages}</span><div>
          <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Previous</button>
          <button type="button" disabled={page >= pages} onClick={() => goToPage(page + 1)}>Next</button>
        </div></footer>}
      </section>
    </>}
    {confirmation && <UserDialog title={confirmation.action === 'unassign' ? 'Remove from role' : 'Confirm role change'} label="Confirm" showClose close={() => confirm(null)} busy={busy} error={failure} submit={submitChange}>
      <p>{confirmation.row?.userName ?? role.name}</p><label>Reason<textarea name="reason" required maxLength={500} rows={3} /></label>
    </UserDialog>}
  </div>
}
