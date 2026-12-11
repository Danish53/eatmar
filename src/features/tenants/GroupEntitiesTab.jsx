import { useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { formatTenantDate, participantId } from './model.js'
import { tenantBase } from './localTenantState.js'
import { taxGroupMembers, taxGroupRecord } from './taxGroup.js'
import { companyName } from './tenantDirectoryModel.js'
import { CopyValue, DetailCard } from './TenantDetailCards.jsx'
import { tenantDisplayId, tenantDisplayStatus, tenantIdOf } from './tenantFlowData.js'
import TenantPill from './TenantPill.jsx'

const statuses = ['Active', 'In Onboarding', 'Pending Approval', 'Suspended', 'Archived']

// Read-only list of every tenant that shares this tenant's VAT Tax Group TRN.
export default function GroupEntitiesTab({ tenant, tenants, listUrl }) {
  const [filters, setFilters] = useState({ q: '', role: '', status: '' })
  const record = taxGroupRecord(tenant)
  if (!record) return <DetailCard title="Group Entities"><p className="tenant-muted">This tenant is not part of a VAT Tax Group.</p></DetailCard>

  const tenantId = tenantIdOf(tenant)
  const rows = tenants.map(row => ({ ...row, id: tenantIdOf(row) }))
  const members = taxGroupMembers(rows.some(row => row.id === tenantId) ? rows : [...rows, { ...tenant, id: tenantId }], record.trn)
  const roleOf = row => row.id === record.representativeId ? 'Representative' : 'Member'
  const representative = members.find(row => row.id === record.representativeId)
  const term = filters.q.trim().toLowerCase()
  const shown = members.filter(row => (!filters.role || roleOf(row) === filters.role) && (!filters.status || tenantDisplayStatus(row) === filters.status)
    && [companyName(row), tenantDisplayId(row), row.tin, row.emirate].some(text => String(text ?? '').toLowerCase().includes(term)))
  const active = members.filter(row => tenantDisplayStatus(row) === 'Active').length
  const filtering = Object.values(filters).some(Boolean)
  const set = key => event => setFilters({ ...filters, [key]: event.target.value })
  const link = row => <Link to={tenantBase + '/' + encodeURIComponent(row.id)} state={{ listUrl }}>{companyName(row)}</Link>
  const facts = [
    ['Group', record.name || 'VAT Tax Group'], ['Group TRN', <CopyValue value={record.trn} label="Group TRN" />],
    ['Entities', members.length], ['Active', active + ' of ' + members.length],
    ['Representative', representative ? link(representative) : 'Not a tenant of this ASP'],
  ]

  return <div className="tenant-entities">
    <dl className="panel tenant-entities-summary">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <DetailCard title="Group Entities" action={<span className="tenant-muted">{shown.length} of {members.length}</span>}>
      <div className="tenant-filters tenant-entities-filters">
        <label>Search<input type="search" placeholder="Name, Tenant ID, TIN, Emirate" value={filters.q} onChange={set('q')} /></label>
        <label>Role<select value={filters.role} onChange={set('role')}><option value="">All roles</option><option>Representative</option><option>Member</option></select></label>
        <label>Status<select value={filters.status} onChange={set('status')}><option value="">All statuses</option>{statuses.map(item => <option key={item}>{item}</option>)}</select></label>
        {filtering && <button type="button" className="tenant-link-button tenant-clear-filters" onClick={() => setFilters({ q: '', role: '', status: '' })}>Clear filters</button>}
      </div>
      <DataTable className="tenant-table tenant-slim" label="Group entities" rows={shown} emptyMessage="No entities match these filters." columns={[
        { id: 'entity', label: 'Entity', render: row => <div className="tenant-cell"><strong>{link(row)}{row.id === tenantId && <em className="tenant-this-entity">This tenant</em>}</strong><small>{tenantDisplayId(row)} · {row.emirate || '—'}</small></div> },
        { id: 'role', label: 'Role', render: row => <TenantPill value={roleOf(row)} /> },
        { id: 'tin', label: 'TIN', render: row => row.tin || '—' },
        { id: 'participant', label: 'Participant ID', render: row => <CopyValue value={row.tin ? participantId(row.tin) : ''} label={'Participant ID for ' + companyName(row)} /> },
        { id: 'status', label: 'Status', render: row => <TenantPill value={tenantDisplayStatus(row)} /> },
        { id: 'joined', label: 'Joined', render: row => formatTenantDate(row.vatGroup.joinedAt) },
      ]} />
    </DetailCard>
  </div>
}
