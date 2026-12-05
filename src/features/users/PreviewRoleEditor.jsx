import { useState } from 'react'
import PermissionAccordion from './PermissionAccordion.jsx'
import { useUserData } from './useUserData.js'
import { userScope } from './UserAdminControls.jsx'

export default function PreviewRoleEditor({ initial, onSave, onCancel, catalog, workspaces, title }) {
  const [draft, setDraft] = useState(initial)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const changedScope = draft.scope !== initial.scope || draft.tenant !== initial.tenant
  const source = useUserData(changedScope && (draft.scope === 'platform' || draft.tenant) ? 'roles' + userScope(draft.scope === 'tenant' ? draft.tenant : null) : null)
  const available = changedScope ? source.data?.catalog ?? [] : catalog
  const codes = available.flatMap(({ items }) => items.map(([code]) => code))
  const selected = draft.permissions.filter(code => codes.includes(code))
  const selectedModules = available.map(({ name, items }) => ({ name, count: items.filter(([code]) => selected.includes(code)).length })).filter(({ count }) => count > 0)

  function update(key, value) {
    setFailure('')
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function change(codes, enabled) {
    update('permissions', enabled ? [...new Set([...selected, ...codes])] : selected.filter((code) => !codes.includes(code)))
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const reason = new FormData(event.currentTarget).get('reason')
    try {
      const error = await onSave({ ...draft, reason, permissions: selected, name: draft.name.trim(), description: draft.description.trim() })
      if (error) setFailure(error)
    } finally { setBusy(false) }
  }

  return <>
    <header className="page-heading"><div><h1>{title ?? (draft.id ? 'Edit Role' : 'Create Role')}</h1><p>Set role information and choose the permissions it includes.</p></div></header>
    <form className="tenant-form preview-role-editor" onSubmit={submit}>
      <div className="preview-role-layout">
        <section className="panel tenant-record-content">
          <h2>Role information</h2>
          <div className="tenant-editor-grid">
            <label>Role name<input value={draft.name} onChange={(event) => update('name', event.target.value)} required maxLength={80} /></label>
            <label>Role type<input readOnly value="Custom" /></label>
            <label>Scope<select value={draft.scope} disabled={Boolean(draft.id)} onChange={(event) => update('scope', event.target.value)}><option value="platform">Platform Role</option><option value="tenant">Tenant Role</option></select></label>
          </div>
          {draft.scope === 'tenant' && <label>Tenant<select required disabled={Boolean(draft.id)} value={draft.tenant} onChange={event => update('tenant', event.target.value)}><option value="">Choose a tenant</option>{workspaces.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
          <label>Description<textarea rows={2} maxLength={500} value={draft.description} onChange={(event) => update('description', event.target.value)} /></label>
          <h2 className="preview-permission-heading">Permissions</h2>
          {source.error && <p className="form-error" role="alert">{source.error}</p>}
          <PermissionAccordion selected={selected} onChange={change} catalog={available} />
          {draft.scope === 'tenant' && <label>Reason<textarea name="reason" required rows={2} maxLength={500} /></label>}
        </section>
        <aside className="panel tenant-record-content preview-role-summary" aria-label="Selected permissions">
          <h2>Selected permissions</h2>
          <p><strong>{selected.length}</strong> of {codes.length} permissions</p>
          <h3>Selected modules</h3>
          {selectedModules.length ? <ul>{selectedModules.map(({ name, count }) => <li key={name}>{name}<span>{count}</span></li>)}</ul> : <p className="tenant-muted">Choose permissions to see them here.</p>}
        </aside>
      </div>
      {failure && <p className="form-error" role="alert">{failure}</p>}
      <div className="tenant-actions preview-role-footer"><button type="button" className="tenant-secondary" onClick={onCancel}>Cancel</button><button type="submit" className="tenant-primary" disabled={busy || (changedScope && !source.data)}>Save Role</button></div>
    </form>
  </>
}
