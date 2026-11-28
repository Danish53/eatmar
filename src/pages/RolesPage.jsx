import { useState } from 'react'
import { ArrowLeft, Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import PermissionAccordion from '../features/users/PermissionAccordion.jsx'
import PreviewRoleEditor from '../features/users/PreviewRoleEditor.jsx'
import { initialAssignments, previewUnits, previewUsers, standardRoles } from '../features/users/rolePreviewData.js'
import '../styles/roles.css'

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const formatDate = (date) => dateFormat.format(new Date(date))
const scopeLabel = (scope) => scope === 'tenant' ? 'Tenant Role' : 'Platform Role'
const detailTabs = [['overview', 'Overview'], ['permissions', 'Permissions'], ['users', 'Assigned Users']]

function RoleBadge({ role }) {
  return <span className={'preview-role-badge' + (role.system ? ' is-system' : '')}>{role.system ? 'System' : 'Custom'}</span>
}

function AssignmentForm({ role, roles, close, save }) {
  const [userId, setUserId] = useState('')
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const value = Object.fromEntries(new FormData(event.currentTarget))
    const failure = save({ ...value, unit: value.unit ?? 'Platform-wide' })
    if (failure) setError(failure)
  }
  return <UserDialog title="Assign Role" busy={false} error={error} close={close} submit={submit} label="Assign Role">
    <label>User<select name="userId" value={userId} onChange={(event) => setUserId(event.target.value)} required><option value="">Select user</option>{previewUsers.filter((user) => user.scope === role.scope).map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
    {userId && <p className="tenant-muted">Organization: {previewUsers.find((user) => user.id === userId)?.organization}</p>}
    {role.scope === 'tenant' && <label>Organizational unit<select name="unit" required><option value="">Select unit</option>{previewUnits.map((unit) => <option key={unit}>{unit}</option>)}</select></label>}
    <label>Assigned role<select name="roleId" defaultValue={role.id} required>{roles.filter((item) => item.scope === role.scope).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label>Assignment status<select name="status"><option>Active</option><option>Inactive</option></select></label>
  </UserDialog>
}

function AssignedUsers({ role, roles, assignments, onAssign }) {
  const rows = assignments.map((entry) => ({ ...entry, user: previewUsers.find((user) => user.id === entry.userId), role: roles.find((item) => item.id === entry.roleId) }))
  const visible = rows.filter((entry) => entry.roleId === role.id)
  const [showGroup, setShowGroup] = useState(false)
  const columns = [
    { id: 'name', label: 'User name', render: ({ user }) => user.name },
    { id: 'email', label: 'Email', render: ({ user }) => user.email },
    { id: 'organization', label: 'Organization', render: ({ user }) => user.organization },
    { id: 'unit', label: 'Organizational unit' },
    { id: 'role', label: 'Assigned role', render: (row) => row.role.name },
    { id: 'status', label: 'Status' },
  ]
  return <div className="preview-assignments">
    <div className="role-detail-header"><h2>Assigned users</h2><button type="button" className="tenant-primary" onClick={onAssign}>Assign Role</button></div>
    <DataTable className="tenant-table" label="Assigned users" rows={visible} columns={columns} emptyMessage="No users have this role." />
    {role.scope === 'tenant' && <>
      <button type="button" className="tenant-link-button" aria-expanded={showGroup} onClick={() => setShowGroup((value) => !value)}>{showGroup ? 'Hide' : 'View'} assignments across units</button>
      {showGroup && <DataTable className="tenant-table" label="Assignments across units" rows={rows.filter((entry) => entry.user.scope === 'tenant')} columns={columns} emptyMessage="No assignments across units." />}
    </>}
  </div>
}

export default function RolesPage() {
  const [params, setParams] = useSearchParams()
  const [roles, setRoles] = useState(standardRoles)
  const [assignments, setAssignments] = useState(initialAssignments)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const scope = params.get('scope') === 'tenant' ? 'tenant' : 'platform'
  const role = roles.find((item) => item.id === params.get('role'))
  const mode = params.get('mode')
  const editing = mode === 'create' || (mode === 'edit' && role && !role.system) || (mode === 'copy' && role)
  const tab = detailTabs.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'overview'
  const list = (value = role?.scope ?? scope) => ({ scope: value })
  const detail = (item, target = 'overview') => ({ scope: item.scope, role: item.id, tab: target })
  const navigate = (value) => setParams(value)
  const assignedCount = (id) => new Set(assignments.filter((entry) => entry.roleId === id).map((entry) => entry.userId)).size

  function saveRole(draft) {
    if (!draft.name) return 'Enter a role name.'
    if (roles.some((item) => item.scope === draft.scope && item.id !== draft.id && item.name.toLowerCase() === draft.name.toLowerCase())) return 'A role with this name already exists in this scope.'
    const now = new Date().toISOString()
    const saved = { ...draft, id: draft.id ?? crypto.randomUUID(), system: false, created: draft.created ?? now, updated: now }
    setRoles((current) => draft.id ? current.map((item) => item.id === draft.id ? saved : item) : [...current, saved])
    setQuery('')
    setNotice(draft.id ? 'Role updated.' : 'Custom role created.')
    navigate(list(saved.scope))
  }

  function saveAssignment(entry) {
    if (assignments.some((item) => item.userId === entry.userId && item.roleId === entry.roleId && item.unit === entry.unit)) return 'This user already has that role in the selected unit.'
    setAssignments((current) => [...current, { ...entry, id: crypto.randomUUID() }])
    const assignedRole = roles.find((item) => item.id === entry.roleId)
    setModal(null)
    setNotice('Role assignment saved.')
    navigate(detail(assignedRole, 'users'))
  }

  function removeRole(event) {
    event.preventDefault()
    const target = modal?.role
    if (!target || target.system) return
    setRoles((current) => current.filter((item) => item.id !== target.id))
    setAssignments((current) => current.filter((entry) => entry.roleId !== target.id))
    setModal(null)
    setNotice('Custom role deleted.')
    navigate(list(target.scope))
  }

  const actions = (item) => <div className="tenant-actions preview-role-actions">
    <Link className="tenant-secondary" to={'?' + new URLSearchParams(detail(item))}>View</Link>
    {!item.system && <button className="tenant-secondary" type="button" onClick={() => navigate({ ...detail(item), mode: 'edit' })}>Edit</button>}
    <button className="tenant-secondary" type="button" onClick={() => navigate({ ...detail(item), mode: 'copy' })}>Copy Role</button>
    {!item.system && <button className="tenant-secondary preview-danger" type="button" onClick={() => setModal({ kind: 'delete', role: item })}>Delete</button>}
  </div>
  const columns = [
    { id: 'name', label: 'Role', render: (item) => <><Link to={'?' + new URLSearchParams(detail(item))}>{item.name}</Link><small className="preview-role-description">{item.description}</small></> },
    { id: 'system', label: 'Type', render: (item) => <RoleBadge role={item} /> },
    { id: 'permissions', label: 'Permissions', render: (item) => item.permissions.length },
    { id: 'users', label: 'Assigned users', render: (item) => assignedCount(item.id) },
    { id: 'updated', label: 'Last updated', render: (item) => formatDate(item.updated) },
    { id: 'actions', label: 'Actions', render: actions },
  ]
  const filtered = roles.filter((item) => item.scope === scope && (item.name + ' ' + item.description).toLowerCase().includes(query.trim().toLowerCase()))

  return <div className="tenants-view preview-roles">
    {notice && !editing && <p className="company-success" role="status">{notice}</p>}
    {editing ? <PreviewRoleEditor key={mode + ':' + (role?.id ?? scope)} initial={
      mode === 'edit' ? role : mode === 'copy' ? { scope: role.scope, name: role.name + ' Copy', description: role.description, permissions: [...role.permissions] } :
        { scope, name: '', description: '', permissions: [] }
    } onSave={saveRole} onCancel={() => navigate(role ? detail(role, tab) : list())} /> : role ?
      <>
        <Link className="tenant-back" to={'?' + new URLSearchParams(list())}><ArrowLeft size={16} /> Back to roles</Link>
        <header className="panel preview-role-panel preview-role-heading">
          <div><div className="preview-role-title"><h1>{role.name}</h1><RoleBadge role={role} /></div><p className="tenant-muted">{scopeLabel(role.scope)} · {role.permissions.length} permissions · {assignedCount(role.id)} assigned users</p>{role.description && <p>{role.description}</p>}</div>
          <div className="tenant-actions">
            {!role.system && <button type="button" className="tenant-secondary" onClick={() => navigate({ ...detail(role, tab), mode: 'edit' })}>Edit Role</button>}
            <button type="button" className="tenant-primary" onClick={() => navigate({ ...detail(role, tab), mode: 'copy' })}>Copy Role</button>
          </div>
        </header>
        <section className="panel preview-role-detail">
          <nav className="tenant-detail-tabs" aria-label="Role details">{detailTabs.map(([id, label]) => <Link key={id} aria-current={tab === id ? 'page' : undefined} to={'?' + new URLSearchParams(detail(role, id))}>{label}</Link>)}</nav>
          <div className="preview-role-panel">
            {tab === 'overview' && <dl className="tenant-facts">{[
              ['Role type', scopeLabel(role.scope)], ['Total permissions', role.permissions.length], ['Assigned users', assignedCount(role.id)],
              ['Created date', formatDate(role.created)], ['Last updated', formatDate(role.updated)],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
            {tab === 'permissions' && <PermissionAccordion key={role.id} selected={role.permissions} />}
            {tab === 'users' && <AssignedUsers role={role} roles={roles} assignments={assignments} onAssign={() => setModal({ kind: 'assign' })} />}
          </div>
        </section>
      </> :
      <>
        <header className="page-heading"><div><h1>Roles & Permissions</h1><p>Manage platform and tenant roles, configure permissions and control access across organizational units.</p></div><button type="button" className="tenant-primary" onClick={() => navigate({ scope, mode: 'create' })}><Plus size={16} /> Create Role</button></header>
        <section className="panel preview-role-detail">
          <nav className="tenant-detail-tabs" aria-label="Role scopes">{[['platform', 'Platform Roles'], ['tenant', 'Tenant Roles']].map(([id, label]) => <Link key={id} to={'?' + new URLSearchParams(list(id))} aria-current={scope === id ? 'page' : undefined}>{label}</Link>)}</nav>
          <div className="preview-role-panel">
            <label className="preview-role-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search roles" placeholder="Search roles" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <DataTable className="tenant-table preview-roles-table" label={scopeLabel(scope) + ' listing'} columns={columns} rows={filtered} onRowClick={(item) => navigate(detail(item))} emptyMessage="No roles match your search." />
          </div>
        </section>
      </>}
    {modal?.kind === 'assign' && role && <AssignmentForm role={role} roles={roles} close={() => setModal(null)} save={saveAssignment} />}
    {modal?.kind === 'delete' && <UserDialog title="Delete Custom Role" busy={false} close={() => setModal(null)} submit={removeRole} label="Delete Role">
      <p><strong>{modal.role.name}</strong> · {assignedCount(modal.role.id)} assigned users</p>
      <p className="status-warning">This removes the role and its assignments from the preview.</p>
    </UserDialog>}
  </div>
}
