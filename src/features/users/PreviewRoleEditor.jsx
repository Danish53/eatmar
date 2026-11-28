import { useState } from 'react'
import PermissionAccordion from './PermissionAccordion.jsx'
import { allPermissions, permissionGroups } from './rolePreviewData.js'

export default function PreviewRoleEditor({ initial, onSave, onCancel }) {
  const [draft, setDraft] = useState(initial)
  const [failure, setFailure] = useState('')
  const selected = draft.permissions
  const title = draft.id ? 'Edit Role' : 'Create Role'
  const selectedModules = permissionGroups.map((group) => ({ ...group, count: group.codes.filter((code) => selected.includes(code)).length })).filter(({ count }) => count > 0)

  function update(key, value) {
    setFailure('')
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function change(codes, enabled) {
    update('permissions', enabled ? [...new Set([...selected, ...codes])] : selected.filter((code) => !codes.includes(code)))
  }

  function submit(event) {
    event.preventDefault()
    const error = onSave({ ...draft, name: draft.name.trim(), description: draft.description.trim() })
    if (error) setFailure(error)
  }

  return <>
    <header className="page-heading"><div><h1>{title}</h1><p>Set role information and choose the permissions it includes.</p></div></header>
    <form className="tenant-form preview-role-editor" onSubmit={submit}>
      <div className="preview-role-layout">
        <section className="panel preview-role-panel">
          <h2>Role information</h2>
          <div className="preview-role-fields">
            <label>Role name<input value={draft.name} onChange={(event) => update('name', event.target.value)} required maxLength={80} /></label>
            <label>Role type<select value={draft.scope} disabled={Boolean(draft.id)} onChange={(event) => update('scope', event.target.value)}><option value="platform">Platform Role</option><option value="tenant">Tenant Role</option></select></label>
          </div>
          <label>Description<textarea rows={2} maxLength={500} value={draft.description} onChange={(event) => update('description', event.target.value)} /></label>
          <h2 className="preview-permission-heading">Permissions</h2>
          <PermissionAccordion selected={selected} onChange={change} />
        </section>
        <aside className="panel preview-role-panel preview-role-summary" aria-label="Selected permissions">
          <h2>Selected permissions</h2>
          <p><strong>{selected.length}</strong> of {allPermissions.length} permissions</p>
          <h3>Selected modules</h3>
          {selectedModules.length ? <ul>{selectedModules.map(({ name, count }) => <li key={name}>{name}<span>{count}</span></li>)}</ul> : <p className="tenant-muted">Choose permissions to see them here.</p>}
        </aside>
      </div>
      {failure && <p className="form-error" role="alert">{failure}</p>}
      <div className="tenant-actions preview-role-footer"><button type="button" className="tenant-secondary" onClick={onCancel}>Cancel</button><button type="submit" className="tenant-primary">Save Role</button></div>
    </form>
  </>
}
