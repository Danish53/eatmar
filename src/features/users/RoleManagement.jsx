import { useState } from 'react'
import { Copy, Plus, ShieldCheck, X } from 'lucide-react'
import { userRequest } from './api.js'
import { userDate } from './UserAdminControls.jsx'
import { useUserData } from './useUserData.js'
import '../../styles/roles.css'

function RoleEditor({ draft, catalog, setDraft, onSave, onCancel, busy }) {
  function change(code, checked) {
    setDraft({ ...draft, permissions: checked ? [...draft.permissions, code] : draft.permissions.filter((item) => item !== code) })
  }

  return <form className="tenant-form role-editor" onSubmit={(event) => { event.preventDefault(); onSave(draft) }}>
    <h2>{draft.id ? 'Edit role' : 'Create role'}</h2>
    <label>Role name<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required maxLength={80} disabled={busy} /></label>
    <label>Description<textarea value={draft.description ?? ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} maxLength={500} rows={2} disabled={busy} /></label>
    <PermissionList catalog={catalog} permissions={draft.permissions} onChange={change} disabled={busy} />
    <div className="tenant-actions"><button type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="tenant-primary" disabled={busy}>{busy ? 'Saving…' : 'Save role'}</button></div>
  </form>
}

function PermissionList({ catalog, permissions, onChange, disabled }) {
  return <div className="role-permissions">
    {catalog.map(({ name, items }) => (
      <fieldset key={name} disabled={disabled} className="role-permission-group">
        <legend>{name}</legend>
        {items.map(([code, label]) => {
          const checked = permissions.includes(code)
          return onChange ? <label key={code}>
            <input type="checkbox" checked={checked} onChange={(event) => onChange(code, event.target.checked)} />
            <span>{label}<small>{code}</small></span>
          </label> : checked && <div className="role-permission-item" key={code}>
            {checked ? <ShieldCheck size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}<span>{label}<small>{code} · {checked ? 'Granted' : 'Denied'}</small></span>
          </div>
        })}
      </fieldset>
    ))}
  </div>
}

function RoleAssignments({ role, data, takeAction, busy }) {
  function assign(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    takeAction({ action: fields.has('primary') ? 'replace' : 'assign', userId: fields.get('userId'), unitId: fields.get('unitId') })
  }

  return <section className="role-assignments">
    <h3>Assigned users</h3>
    {!role.assignments.length && <p className="tenant-muted">No users hold this role yet.</p>}
    {!!role.assignments.length && <ul>{role.assignments.map(({ userId, userName, unitId, unitName, primary }) => (
      <li key={userId + ':' + (unitId ?? '')}><div><strong>{userName}</strong><span>{unitName ?? (unitId ? 'Unavailable unit' : data.title)}{primary ? ' · Primary role' : ''}</span></div>
        {data.capabilities.assign && !primary && <button className="tenant-link-button" type="button" disabled={busy} onClick={() => takeAction({ action: 'unassign', userId, unitId })}>Remove assignment</button>}
      </li>
    ))}</ul>}
    {data.capabilities.assign && <form className="tenant-form role-assign-form" onSubmit={assign}>
      <label>User<select name="userId" defaultValue="" required disabled={busy}><option value="">Select user</option>{data.users.map(({ id, name, userId }) => <option key={id} value={id}>{name} · {userId}</option>)}</select></label>
      {!!data.units.length && <label>Scope<select name="unitId" disabled={busy}>
        <option value="">Entire workspace</option>{data.units.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
      <label className="tenant-check"><input type="checkbox" name="primary" disabled={busy} /> Make primary role</label>
      <button className="tenant-secondary" disabled={busy || !data.users.length}>Save assignment</button>
    </form>}
  </section>
}

export default function RoleManagement({ tenantId = null, admin = false }) {
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState(null)
  const [revision, refresh] = useState(0)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const scope = tenantId ? '?tenant=' + encodeURIComponent(tenantId) + (admin ? '&admin=1' : '') : ''
  const { data, error } = useUserData('roles' + scope, revision)
  const role = data?.roles.find(({ id }) => id === selected) ?? data?.roles[0]

  function edit(value) {
    setMessage(null)
    setDraft(value)
  }

  async function save(values, id = null) {
    if (admin && tenantId && !reason.trim()) { setMessage({ error: 'Enter a reason for this tenant role change.' }); return }
    setBusy(true)
    setMessage(null)
    try {
      const result = await userRequest('roles' + (id ? '/' + encodeURIComponent(id) : '') + scope, { data: { ...values, reason: reason.trim() || undefined } })
      setSelected(result.id ?? id ?? '')
      setDraft(null)
      refresh((value) => value + 1)
      setMessage({ success: values.action ? 'Role assignment updated.' : 'Role saved.' })
    } catch (failure) {
      setMessage({ error: failure.message })
    } finally {
      setBusy(false)
    }
  }

  return <div className="roles-page">
    {admin && tenantId && (data?.capabilities.create || data?.capabilities.edit || data?.capabilities.assign) && <label className="tenant-form">Reason for tenant role changes<input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} disabled={busy} /></label>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!data && !error && <p className="tenant-muted" role="status">Loading roles…</p>}
    {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'form-error' : 'company-success'}>{message.error || message.success}</p>}
    {data && <div className="roles-layout">
      <aside className="panel role-sidebar">
        <div className="role-sidebar-header"><h2>{data.title} roles</h2>
          {data.capabilities.create && <button type="button" className="tenant-primary" disabled={busy} onClick={() => edit({ name: '', permissions: [] })}><Plus size={15} aria-hidden="true" /> New role</button>}
        </div>
        <ul>{data.roles.map((item) => (
          <li key={item.id}><button type="button" disabled={busy} aria-pressed={!draft && role?.id === item.id} onClick={() => { setSelected(item.id); edit(null) }}>
            <strong>{item.name}</strong><span>{item.standard ? 'Standard' : 'Custom'} · {item.assignments.length} assignments</span>
          </button></li>
        ))}</ul>
      </aside>
      <section className="panel tenant-section">
        {draft && (draft.id ? data.capabilities.edit : data.capabilities.create) ? <RoleEditor draft={draft} catalog={data.catalog} setDraft={setDraft} busy={busy} onCancel={() => edit(null)} onSave={(values) => save(values, values.id)} />
          : role && <>
            <header className="role-detail-header">
              <div><h2>{role.name}</h2><p className="tenant-muted">{tenantId ? 'Tenant role' : 'Platform role'} · {role.permissions.length} permissions{role.createdAt && ' · Created ' + userDate(role.createdAt)}</p>{role.description && <p>{role.description}</p>}</div>
              {(data.capabilities.create || data.capabilities.edit) && <div className="tenant-actions">
                {data.capabilities.edit && !role.standard && <button type="button" onClick={() => edit(role)}>Edit role</button>}
                {data.capabilities.create && <button type="button" onClick={() => edit({ name: role.name + ' copy', permissions: role.permissions })}><Copy size={15} aria-hidden="true" /> Copy role</button>}
              </div>}
            </header>
            <PermissionList catalog={data.catalog} permissions={role.permissions} />
            <RoleAssignments key={role.id} role={role} data={data} takeAction={(values) => save(values, role.id)} busy={busy} />
          </>}
      </section>
    </div>}
  </div>
}


