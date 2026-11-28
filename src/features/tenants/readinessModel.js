import { applicationStatus, setupPending } from './onboardingApplicationModel.js'

export const gates = [
  ['legal','Legal identity','Review legal evidence and confirm the legal entity association.'],
  ['tax','Tax identity','Verify applicable TRN and TIN, tax evidence and any Tax Group membership.'],
  ['asp','ASP relationship','Confirm the commercial agreement and service scope.'],
  ['participant','Peppol participant','Confirm assigned ID, metadata, document types and process identifiers.'],
  ['technical','Technical configuration','Review production endpoint, valid certificate and supported document and process types.'],
  ['integration','Integration testing','Review evidence for the applicable Portal, API, ERP or SFTP methods.'],
  ['invoice','Invoice testing','Review positive and negative validation and exchange test results.'],
  ['reporting','Reporting testing','Review authorized test evidence and reporting acknowledgement.'],
  ['access','Users & access','Review tenant administrator, role assignments and required permissions.'],
  ['operations','Operations','Confirm monitoring, support, incident and retry readiness.'],
]
export const integrationMethods = ['Portal','API','ERP','SFTP']
export const gateStatuses = ['Not Started','In Progress','Passed','Failed','Blocked']
export const verificationStatuses = ['Pending','Verified','Rejected','Expired','Needs Clarification']
export const environments = ['Sandbox','Production']
export const modules = [
  ['tax-profiles','Tax Profiles','tax'], ['tax-groups','Tax Groups','groups'],
  ['participants','Participant Directory','participant'], ['go-live','Go-Live Readiness','readiness'],
]
export const modulePath = (id) => '/operations/' + id
export const entityName = (row) => row.legalName ?? row.name
export const mask = (value) => value ? '•••• ' + String(value).slice(-4) : '—'
export const approved = (tenant) => applicationStatus(tenant.onboarding?.status) === setupPending
export const production = (tenant) => tenant.phase4?.participants?.Production
export const currentMembership = (member, day = new Date().toISOString().slice(0,10)) => member.start <= day && (!member.end || member.end >= day)
export const groupRecords = (rows) => rows.flatMap((tenant) => tenant.phase4?.groups ?? [])
export function taxProfile(tenant) {
  return { trn:tenant.trn, tin:tenant.tin, registration: tenant.vatRegistered == null ? 'Not Provided' : tenant.vatRegistered ? 'Registered' : 'Not registered', effectiveFrom:tenant.vatEffective, verification:'Pending', ...tenant.phase4?.tax }
}
export function certificateStatus(participant, now = Date.now()) {
  if (!participant?.certificateExpiry) return participant?.certificateStatus ?? 'Unavailable'
  const days = (Date.parse(participant.certificateExpiry + 'T23:59:59Z') - now) / 86400000
  if (days < 0) return 'Expired'
  return participant.certificateStatus === 'Valid' && days <= 30 ? 'Expiring' : participant.certificateStatus
}
export function gateBlocker(tenant,key,groups) {
  const participant = production(tenant)
  if (key === 'tax') {
    const tax = taxProfile(tenant)
    if (tax.verification !== 'Verified' || tax.reverify) return 'Tax evidence review is pending.'
    const current = groups.filter((group) => group.members.some((member) => member.tenantId === tenant.id && currentMembership(member)))
    if ((tax.groupReference || tenant.vatGroup?.member) && !current.length) return 'Review the claimed Tax Group membership.'
    if (current.some((group) => group.verification !== 'Verified')) return 'Verify the applicable Tax Group.'
  }
  if (key === 'participant' && (!participant?.identifier || participant.registration !== 'Verified' || participant.activation !== 'Active' || participant.smp !== 'Verified' || participant.expected !== 'Confirmed' || !participant.documents || !participant.processes)) return 'Verify the production participant and its service metadata.'
  if (key === 'technical' && (participant?.endpointStatus !== 'Verified' || !participant?.certificate || !participant?.certificateExpiry || !['Valid','Expiring'].includes(certificateStatus(participant)))) return 'Record a verified production endpoint and a valid certificate.'
  return ''
}
export function readiness(tenant,groups) {
  const reviews = tenant.phase4?.gates ?? {}
  const remaining = gates.filter(([key]) => reviews[key]?.status !== 'Passed' || gateBlocker(tenant,key,groups))
  const failed = remaining.some(([key]) => ['Failed','Blocked'].includes(reviews[key]?.status) || (reviews[key]?.status === 'Passed' && gateBlocker(tenant,key,groups)))
  const status = failed ? 'Action Required' : !remaining.length ? 'Ready for Activation' : Object.keys(reviews).length ? 'Testing' : 'Approved - Setup Pending'
  return { remaining, status: tenant.phase4?.decision && !remaining.length && tenant.status === 'Active' ? 'Active' : status, passed: gates.length - remaining.length }
}
