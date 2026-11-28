import { useState } from 'react'
import { companyName, eligibleParents } from './tenantDirectoryModel.js'

export default function TenantParentFields({ rows, value, onChange }) {
  const [search, setSearch] = useState('')
  const parents = eligibleParents(rows)
  const matches = parents.filter((row) => row.id === value || (companyName(row) + ' ' + row.id).toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    <label>Find parent company<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <label>Parent company <span aria-hidden="true">*</span><select name="parentId" required value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{matches.length ? 'Select parent company' : 'No eligible matches'}</option>
      {matches.map((row) => <option key={row.id} value={row.id}>{companyName(row)}</option>)}
    </select></label>
  </>
}
