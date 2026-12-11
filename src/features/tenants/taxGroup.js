// A VAT Tax Group is created by the FTA through EmaraTax. `tenant.vatGroup` is that read-only record:
// { trn, representativeId, effectiveFrom, joinedAt, status: 'Active' | 'Disbanded', endedAt }.
// Nothing in this portal writes it. Members are derived from the tenants sharing one Group TRN.
const trnPattern = /^1\d{12}03$/
const day = value => String(value ?? '').slice(0, 10)

export const taxGroupRecord = tenant => trnPattern.test(tenant?.vatGroup?.trn ?? '') ? tenant.vatGroup : null

export function groupTrnOf(tenant) {
  const record = taxGroupRecord(tenant)
  return record && record.status !== 'Disbanded' ? record.trn : ''
}

export const vatTrnOf = tenant => groupTrnOf(tenant) || tenant?.trn || ''

// Seller or buyer VAT TRN (IBT-031 / IBT-048) as it applied on the invoice date.
export function invoiceTrn(tenant, issued) {
  const record = taxGroupRecord(tenant)
  const date = day(issued)
  const from = day(record?.joinedAt ?? record?.effectiveFrom)
  const to = day(record?.endedAt)
  const covered = record && date && from && date >= from && (to ? date <= to : record.status !== 'Disbanded')
  return covered ? record.trn : tenant?.trn
}

export function taxGroupMembers(tenants, trn) {
  const representative = row => Number(row.id === row.vatGroup.representativeId)
  return tenants.filter(row => taxGroupRecord(row)?.trn === trn)
    .sort((a, b) => representative(b) - representative(a) || a.name.localeCompare(b.name))
}
