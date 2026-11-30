export const tenantTypes = ['Parent Company', 'Subsidiary']
export const canEditTenant = (row, permitted) => Boolean(permitted && row && !['Archived', 'Invited'].includes(row.status) && (row.grant?.status ?? row.grantStatus) !== 'Revoked')
export const pendingStatuses = ['Invited', 'In Onboarding', 'Pending Approval']
const transitions = { Active: ['Suspended', 'Archived'], Suspended: ['Active', 'Archived'], 'Pending Approval': ['Active', 'Suspended', 'Archived'], 'In Onboarding': ['Archived'], Invited: [] }

const statusPermission = { Suspended:'tenants:suspend', Archived:'tenants:archive', Active:'tenants:reactivate' }
export const managedStatusTargets = (status,can) => (transitions[status] ?? []).filter(target=>target==='Active' && status==='Pending Approval' ? can('tenants:approve') && can('tenants:activate') : can(statusPermission[target]))

export const companyType = (tenant) => tenant.type ?? (tenant.parentId ? 'Subsidiary' : 'Parent Company')
export const companyName = (tenant) => tenant.legalName ?? tenant.name
export const tenantCountry = (tenant) => tenant.country ?? 'AE'
export const eligibleParents = (rows, id) => rows.filter((row) => row.id !== id && companyType(row) === 'Parent Company' && !row.parentId && !['Archived', 'Suspended', 'Disconnected', 'Invited'].includes(row.status) && row.grant?.status !== 'Revoked')
export const previewTargets = (tenant) => tenant.grant?.status === 'Revoked' ? [] : (transitions[tenant.status] ?? []).filter((target) => !(target === 'Active' && tenant.onboarding && tenant.status === 'Pending Approval'))
export const onboardingLabel = (tenant) => tenant.stage === 'Complete' ? 'Completed' : tenant.stage ? 'In Progress' : 'Not Started'
const normalize = (value) => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

export function tenantDraftProblem(rows, values, current) {
  if (!values.name?.trim()) return 'Enter the registered legal name.'
  if (!current && !tenantTypes.includes(values.type)) return 'Select a tenant type.'
  if (!current && values.type === 'Subsidiary' && !eligibleParents(rows).some(({ id }) => id === values.parentId)) return 'Select an eligible parent company.'
  if (values.trn && values.trn !== current?.trn && !/^1\d{12}03$/.test(values.trn)) return 'Enter a 15-digit TRN starting with 1 and ending in 03.'
  if (values.tin && values.tin !== current?.tin && !/^\d{10}$/.test(values.tin)) return 'Enter a 10-digit TIN.'
  if (values.vat === 'yes' && !values.trn) return 'Enter a TRN for the VAT-registered company.'
  if (values.vat === 'no' && (values.trn || values.vatEffective)) return 'Clear the TRN and VAT effective date for a company that is not VAT registered.'
  for (const row of rows) {
    if (row.id === current?.id) continue
    for (const [label, value, existing] of [
      ['Registered name', values.name, companyName(row)], ['Registration number', values.legalId, row.profile?.legalId ?? row.legalId],
      ['TRN', values.trn, row.trn], ['TIN', values.tin, row.tin],
    ]) {
      if (normalize(value) && normalize(value) === normalize(existing)) {
        return label + ' matches ' + companyName(row) + '. Review the existing tenant before saving.'
      }
    }
  }
  return ''
}
