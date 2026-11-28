import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { ParentPicker } from './TenantRelationshipFields.jsx'
import { TenantStatus } from './TenantStatusDialog.jsx'
import { tenantRequest } from './api.js'
import { useTenantData } from './useTenantData.js'

const tenantPath = '/operations/tenants/'

export default function CompanyStructure({ tenantId, listUrl, canManage, canCreate, onHierarchyChange }) {
  const path = '/' + encodeURIComponent(tenantId) + '/structure'
  const { data, error: loadError } = useTenantData(path)
  const [updated, setUpdated] = useState(null)
  const [action, setAction] = useState(null)
  const [newParent, setNewParent] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [saving, setSaving] = useState(false)
  const dialog = useRef(null)
  const company = updated ?? data

  useEffect(() => {
    if (action?.type === 'move') dialog.current?.showModal()
  }, [action])

  function open(type, unit) {
    setFeedback(null)
    setNewParent(null)
    setAction({ type, unit })
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const fields = new FormData(event.currentTarget)
    const reason = fields.get('reason')?.trim()
    if (action.type === 'move' && (!newParent || !reason)) return
    const payload = {
      move: { newParentId: newParent?.id, reason },
      link: { subsidiaryTin: fields.get('tin') },
      location: { type: 'Location', name: fields.get('location') },
      deactivate: { deactivateId: action.unit?.id },
    }[action.type]
    setSaving(true)
    setFeedback(null)
    try {
      setUpdated(await tenantRequest(path, { data: payload }))
      setAction(null)
      setFeedback({ message: 'Company relationships and locations updated.' })
      onHierarchyChange?.()
    } catch (failure) {
      setFeedback({ error: failure.message })
    } finally {
      setSaving(false)
    }
  }

  if (!company) return <p className="tenant-message" role={loadError ? 'alert' : 'status'}>{loadError ?? 'Loading company relationships...'}</p>

  const parent = company.parentCompany
  const subsidiaries = company.children.filter(({ tenantId }) => tenantId)
  const locations = company.children.filter(({ type }) => type === 'Location')
  const editable = canManage && company.status !== 'Archived'
  const buttons = (label) => <div className="tenant-actions">
    <button type="button" disabled={saving} onClick={() => { setAction(null); setFeedback(null) }}>Cancel</button>
    <button type="submit" disabled={saving || (action.type === 'move' && !newParent)} className="tenant-primary">{saving ? 'Saving...' : label}</button>
  </div>
  const error = feedback?.error && <p role="alert" className="form-error">{feedback.error}</p>

  return <div className="company-structure">
    {feedback?.message && <p className="company-success" role="status">{feedback.message}</p>}
    {parent && <section className="company-unit-form">
      <h3>Parent Company</h3>
      <dl className="tenant-facts company-structure-facts">
        <div><dt>Company name</dt><dd>{parent.name}</dd></div>
        <div><dt>Parent Tenant ID</dt><dd>{parent.id}</dd></div>
      </dl>
      <div className="tenant-actions">
        <Link className="tenant-secondary" to={tenantPath + encodeURIComponent(parent.id) + '?tab=structure'} state={{ listUrl }}>View Parent Company</Link>
        {editable && <button className="tenant-secondary" type="button" onClick={() => open('move')}>Change parent</button>}
      </div>
    </section>}
    {(!parent || subsidiaries.length > 0) && <section className="company-relationship-section">
      <div className="company-embedded-header">
        <h3>Subsidiaries ({company.subsidiaryCount})</h3>
        <div className="tenant-actions">
          {canCreate && company.canOwnSubsidiaries && <Link className="tenant-primary" to={tenantPath + 'new'} state={{ listUrl, groupLink: { parentId: tenantId, parentName: company.name, type: 'Subsidiary' } }}>Create subsidiary</Link>}
          {editable && company.canOwnSubsidiaries && <button type="button" className="tenant-secondary" onClick={() => open('link')}>Link existing company</button>}
        </div>
      </div>
      <DataTable className="tenant-table" label="Subsidiaries" rows={subsidiaries} emptyMessage="No subsidiaries linked to this company." columns={[
        { id: 'name', label: 'Company name', render: (row) => <Link to={tenantPath + encodeURIComponent(row.tenantId)} state={{ listUrl, groupLink: { parentId: tenantId } }}>{row.name}</Link> },
        { id: 'tenantId', label: 'Tenant ID' }, { id: 'participant', label: 'Participant ID' },
        { id: 'status', label: 'Account status', render: (row) => <TenantStatus status={row.status} /> },
      ]} />
    </section>}
    {action?.type === 'link' && <form className="tenant-form company-unit-form" onSubmit={submit}>
      <label>Subsidiary TIN<input name="tin" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required disabled={saving} /></label>
      {error}{buttons('Link subsidiary')}
    </form>}
    {action?.type === 'move' && <dialog ref={dialog} className="tenant-status-dialog" aria-labelledby="change-parent-title" onCancel={(event) => { event.preventDefault(); if (!saving) setAction(null) }}>
      <header className="status-modal-header"><h2 id="change-parent-title">Change parent company</h2></header>
      <form className="tenant-form" onSubmit={submit}>
        <p className="tenant-muted">Group reporting will follow the new parent. The subsidiary keeps its tenant and tax identity.</p>
        <fieldset disabled={saving} className="onboarding-controls">
          <ParentPicker parent={newParent} onChange={setNewParent} excludeId={parent?.id} />
          <label>Reason<textarea name="reason" maxLength={500} rows={3} required /></label>
        </fieldset>
        {error}{buttons('Confirm change')}
      </form>
    </dialog>}
    <section className="company-relationship-section">
      <div className="company-embedded-header"><h3>Business locations</h3>{editable && <button className="tenant-secondary" type="button" onClick={() => open('location')}>Add business location</button>}</div>
      {locations.length ? <ul className="company-location-list">{locations.map((unit) => <li key={unit.id}>
        <span>{unit.name}</span><TenantStatus status={unit.status} />
        {editable && unit.status === 'Active' && <button className="tenant-secondary" type="button" onClick={() => open('deactivate', unit)}>Deactivate</button>}
      </li>)}</ul> : <p className="tenant-muted">No business locations recorded.</p>}
      {action?.type === 'location' && <form className="tenant-form company-unit-form" onSubmit={submit}>
        <label>Location name<input name="location" maxLength={120} required disabled={saving} /></label>
        {error}{buttons('Save location')}
      </form>}
      {action?.type === 'deactivate' && <form className="tenant-form company-unit-form" onSubmit={submit}>
        <p>Deactivate {action.unit.name}? It will remain in the company record.</p>
        {error}{buttons('Confirm deactivation')}
      </form>}
    </section>
  </div>
}
