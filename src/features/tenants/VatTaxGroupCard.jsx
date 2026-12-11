import { Link } from 'react-router-dom'
import { formatTenantDate } from './model.js'
import { tenantBase } from './localTenantState.js'
import { taxGroupMembers, taxGroupRecord } from './taxGroup.js'
import { companyName } from './tenantDirectoryModel.js'
import { CopyValue, DetailCard, DetailFacts } from './TenantDetailCards.jsx'
import { tenantIdOf } from './tenantFlowData.js'
import TenantPill from './TenantPill.jsx'

// View only: the group and its members come from the EmaraTax record on each tenant.
export default function VatTaxGroupCard({ tenant, tenants, listUrl }) {
  const record = taxGroupRecord(tenant)
  if (!record) return <DetailCard title="VAT Tax Group">
    <p className="tenant-muted">Not part of a VAT Tax Group.</p>
    <p className="tenant-muted">This tenant files its own VAT return under its own TRN.</p>
  </DetailCard>

  const tenantId = tenantIdOf(tenant)
  const rows = tenants.map(row => ({ ...row, id: tenantIdOf(row) }))
  const members = taxGroupMembers(rows.some(row => row.id === tenantId) ? rows : [...rows, { ...tenant, id: tenantId }], record.trn)
  const representative = members.find(row => row.id === record.representativeId)
  const link = row => <Link to={tenantBase + '/' + encodeURIComponent(row.id)} state={{ listUrl }}>{companyName(row)}</Link>
  const filedBy = representative ? companyName(representative) : 'Not a tenant of this ASP'

  return <DetailCard title="VAT Tax Group">
    <DetailFacts values={[
      ['Group TRN', <CopyValue value={record.trn} label="Group TRN" />],
      ['Representative member', representative ? link(representative) : filedBy],
      ['Effective from', formatTenantDate(record.effectiveFrom)],
      ['Status', <TenantPill value={record.status === 'Disbanded' ? 'Disbanded' : 'Active'} />],
      ['VAT return filed by', filedBy],
    ]} />
    <p className="tenant-muted">Members are jointly liable for the group's VAT debts for the period of membership. Created by the FTA via EmaraTax — it cannot be edited from this portal.</p>
    <Link className="tenant-secondary" to="?tab=entities" state={{ listUrl }}>View all {members.length} group {members.length === 1 ? 'entity' : 'entities'}</Link>
  </DetailCard>
}
