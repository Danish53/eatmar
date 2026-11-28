import { useState } from 'react'
import { useTenantData } from './useTenantData.js'

export function ParentPicker({ parent, onChange, excludeId, required = true, filter = false, filterId }) {
  const [query, setQuery] = useState('')
  const params = new URLSearchParams({ eligibleParent: '1', q: query, pageSize: '10' })
  if (excludeId) params.set('excludeId', excludeId)
  const { data, error } = useTenantData('?' + params.toString())
  const rows = data?.rows ?? []
  const options = parent && !rows.some(({ id }) => id === parent.id) ? [parent, ...rows] : rows

  return (
    <>
      <label>Find parent company<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or TIN" /></label>
      <label>Parent company
        <select value={filter ? filterId ?? '' : parent?.id ?? ''} required={required} onChange={(event) => onChange(filter ? event.target.value : options.find(({ id }) => id === event.target.value) ?? null)}>
          <option value="">{filter ? 'All parent companies' : 'Select parent company'}</option>
          {filter && filterId && !options.some(({ id }) => id === filterId) && <option value={filterId}>Selected parent company</option>}
          {options.map(({ id, name, tin }) => <option key={id} value={id}>{name} · {tin}</option>)}
        </select>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!error && !data && <p className="tenant-muted" role="status">Loading companies…</p>}
      {data?.total > rows.length && <p className="tenant-muted">Refine your search to find more companies.</p>}
      {data?.total === 0 && <p className="tenant-muted">No companies match your search.</p>}
    </>
  )
}

export default function TenantRelationshipFields({ type, parent, onTypeChange, onParentChange, fixedGroup }) {
  return (
    <section className="onboard-section">
      <h2>Organization relationship</h2>
      <div className="onboard-field-grid">
        {fixedGroup ? <>
          <label>Company type<input value={fixedGroup.type} readOnly /></label>
          <label>Parent company<input value={fixedGroup.parentName} readOnly /></label>
        </> : <>
          <label>Tenant type
            <select value={type} name="tenantType" onChange={(event) => onTypeChange(event.target.value)}>
              <option value="">Parent Company</option>
                  <option value="Subsidiary">Subsidiary Company</option>
            </select>
          </label>
          {type && <ParentPicker parent={parent} onChange={onParentChange} />}
        </>}
      </div>
      <p className="tenant-muted">{fixedGroup || type
        ? 'This legal entity has its own TIN and Participant ID and is linked to the selected parent.'
        : 'A parent company can operate independently or own subsidiaries.'}</p>
    </section>
  )
}
