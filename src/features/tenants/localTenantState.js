import { recordDemoChange } from '../users/demoAudit.js'
import { invitationWindow, inviteValidity, isProspect, resendWaitMessage } from './tenantInvitation.js'
import { readPlatformPolicy } from '../users/platformPolicy.js'
import { previewFixtures } from '../../app/previewMode.js'
import { approved, currentMembership, environments, gateBlocker, gates, gateStatuses, integrationMethods, groupRecords, production, readiness, taxProfile, verificationStatuses } from './readinessModel.js'
import { useSyncExternalStore } from 'react'
import { appointmentBlocker, emaraTaxSource, setupPending, invitationStatus, requiredDocuments, reviewable, submissionProblem } from './onboardingApplicationModel.js'
import { removeArchivedMembership } from './groupMembership.js'
import { juniperGroupMemberAdded, sampleTenants } from './tenantPreviewData.js'
import { eligibleParents, previewTargets, tenantDraftProblem, tenantTypes } from './tenantDirectoryModel.js'

export const tenantBase = '/super-admin/tenants'
export const tenantStatuses = ['Invited', 'In Onboarding', 'Pending Approval', 'Active', 'Suspended', 'Archived']
const storageKey = 'asp-local-tenant-preview'
const listeners = new Set()
const inviteLifetime = () => inviteValidity(readPlatformPolicy())
let tenants = readTenants()

function withSampleInvites(rows) {
  if (!previewFixtures) return rows
  const key = 'asp-demo-invite-samples'
  let samples = JSON.parse(sessionStorage.getItem(key) ?? '{}')
  const now = Date.now()
  for (const [id, age] of [['sample-tenant-11', 300], ['sample-tenant-08', 30]]) {
    if (!samples[id]) {
      const sent = now - age * 60_000
      samples[id] = { id: crypto.randomUUID(), status: 'Sent', sentAt: new Date(sent).toISOString(), expiresAt: new Date(sent + inviteLifetime()).toISOString(), firstUserRoles: ['Tenant Admin'] }
    }
  }
  sessionStorage.setItem(key, JSON.stringify(samples))
  return rows.map(row => {
    if (!samples[row.id] || row.invitation || row.onboarding) return row
    const invitation = { ...samples[row.id], email: row.email }
    return { ...row, status: 'Invited', stage: undefined, source: 'Invite', grant: undefined, grantStatus: undefined, tin: '', trn: '', participantId: '', legalEntityId: undefined,
      invitation, invitationStatus: 'Pending', inviteExpiresAt: invitation.expiresAt, invoicesThisMonth: 0, quotaUsed: 0 }
  })
}

function nextTenantNumber() {
  const key = 'asp-tenant-number-sequence'
  const storage = previewFixtures ? localStorage : sessionStorage
  const next = 1 + Math.max(sampleTenants.length, Number(storage.getItem(key)) || 0, ...tenants.map(row => Number(row.tenantNumber?.split('-').at(-1)) || 0))
  storage.setItem(key, String(next))
  return 'TEN-' + String(next).padStart(3, '0')
}

function readTenants() {
  try { return readLocalTenantState() } catch { return [] }
}

export function readLocalTenantState() {
  try {
    const stored = previewFixtures ? localStorage.getItem(storageKey) : null
    const prior = sessionStorage.getItem(storageKey)
    const data = JSON.parse(stored ?? prior ?? '[]')
    if (!Array.isArray(data)) throw new Error('Invalid tenant state')
    if (previewFixtures && stored === null && prior !== null) {
      localStorage.setItem(storageKey, prior)
      sessionStorage.removeItem(storageKey)
    }
    let legacyNumber = Math.max(sampleTenants.length, ...data.map(row => Number(row.tenantNumber?.split('-').at(-1)) || 0))
    const migrated = data.map(tenant => {
      const sample = sampleTenants.find(row => row.id === tenant.id)
      if (!sample) return tenant.tenantNumber ? tenant : { ...tenant, tenantNumber: 'TEN-' + String(++legacyNumber).padStart(3, '0') }
      const identity = sample.tin && !tenant.invitation ? { trn: sample.trn, tin: sample.tin, participantId: sample.participantId, source: sample.source, vatRegistered: sample.vatRegistered, ...(Number(tenant.identityVersion) < 1 || tenant.identityVersion == null ? { emirate: sample.emirate } : {}), identityVersion: 1 } : {}
      const prospect = tenant.invitation && !tenant.grant ? { legalEntityId: tenant.legalEntityId, trn: tenant.trn ?? '', tin: tenant.tin ?? '', participantId: tenant.participantId ?? '' } : {}
      return { ...sample, ...tenant, ...prospect, tenantNumber: tenant.tenantNumber ?? sample.tenantNumber, ...identity,
        grant: tenant.grant ?? (tenant.invitation ? undefined : sample.grant),
        mandates: tenant.mandates ?? sample.mandates, smp: tenant.smp ?? sample.smp,
        taxVerification: tenant.taxVerification === 'Verified (sample)' ? 'Verified' : tenant.taxVerification ?? sample.taxVerification,
        profile: { ...sample.profile, ...tenant.profile },
        branches: tenant.branches?.map(branch => ['Main Branch', 'Abu Dhabi Branch'].includes(branch.name) ? sample.branches.find(row => row.id === branch.id) ?? branch : branch) ?? sample.branches,
        audit: [
          ...(tenant.audit ?? []).filter(event => event.id !== juniperGroupMemberAdded.id)
            .map(event => event.id === sample.audit[0].id && event.after == null ? { ...event, before: null, after: sample.audit[0].after } : event),
          ...sample.audit.filter(event => event.id === juniperGroupMemberAdded.id),
        ] }
    })
    const removed = previewFixtures ? JSON.parse(localStorage.getItem('asp-preview-removed-invites') ?? '[]') : []
    return previewFixtures ? withSampleInvites([...migrated, ...sampleTenants.filter(sample => !removed.some(event => event.tenantId === sample.id) && !data.some(({ id }) => id === sample.id))]) : data.filter(({ sample }) => !sample)
  } catch {
    throw new Error('Could not load onboarding activity from this browser.')
  }
}

export function reloadLocalTenants() {
  tenants = readLocalTenantState()
  listeners.forEach((listener) => listener())
}

export function inviteExpiry(tenant) {
  return tenant.inviteExpiresAt ? Date.parse(tenant.inviteExpiresAt) : Date.parse(tenant.joinedAt) + inviteLifetime()
}

export function isActiveTenantInvite(tenant, now = Date.now()) {
  if (tenant.status !== 'Invited') return false
  const expires = inviteExpiry(tenant)
  return Number.isFinite(expires) && expires > now
}

function commit(next) {
  if (previewFixtures) localStorage.setItem(storageKey, JSON.stringify(next))
  else sessionStorage.setItem(storageKey, JSON.stringify(next))
  tenants = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLocalTenants() {
  return useSyncExternalStore(subscribe, () => tenants)
}

export function tenantKey(row) {
  return row.id
}

export function invitePending(row) {
  return row.status === 'Invited' || row.invitationStatus === 'Pending'
}

function audit(tenant, action, before, after, reason, actor = 'Local Super Admin') {
  return [{ id: crypto.randomUUID(), at: new Date().toISOString(), actor, action, before, after, reason }, ...(tenant.audit ?? [])]
}

export function inviteLocalTenant({ businessName, businessEmail, expectedTin, contactName, type, message }) {
  if (!businessName || !businessEmail) throw new Error('Enter the business name and email.')
  if (expectedTin && !/^\d{10}$/.test(expectedTin)) throw new Error('Expected TIN must contain 10 digits.')
  if (type && !tenantTypes.includes(type)) throw new Error('Select a tenant type.')
  const matches = tenants.filter((row) => !row.sample && [row.email, row.contactEmail, row.onboarding?.email].some((value) => value?.toLowerCase() === businessEmail.toLowerCase()))
  if (matches.length > 1) throw new Error('This email matches multiple tenant records.')
  const existing = matches[0]
  if (existing?.invitation && ['Sent', 'Accepted'].includes(invitationStatus(existing.invitation))) throw new Error('An active invitation already exists.')
  if (existing?.status === 'Invited' && !existing.invitation && isActiveTenantInvite(existing)) throw new Error('An active invitation already exists.')
  if (existing && (['Archived', 'Suspended'].includes(existing.status) || existing.grant?.status === 'Revoked')) throw new Error('This tenant cannot receive an onboarding invitation.')
  if (existing && type && type !== (existing.type ?? 'Parent Company')) throw new Error('Select the existing tenant relationship.')
  const now = new Date().toISOString()
  const invitation = { id: crypto.randomUUID(), status: 'Sent', email: businessEmail, name: contactName, message, firstUserRoles: ['Tenant Admin'], sentAt: now, expiresAt: new Date(Date.now() + inviteLifetime()).toISOString() }
  const row = existing ?? { id: crypto.randomUUID(), tenantNumber: nextTenantNumber(), name: businessName, type, parentId: '', profile: { contactName, email: businessEmail }, email: businessEmail, contactEmail: businessEmail, expectedTin, status: 'Invited', invitationStatus: 'Pending', source: 'Invite', joinedAt: now, invoicesThisMonth: 0, quotaUsed: 0, audit: [], users: [], invoiceRecords: [], certificates: [] }
  const next = { ...row, invitation, inviteExpiresAt: invitation.expiresAt, audit: audit(row, 'Invitation recorded', null, 'Sent') }
  commit(existing ? tenants.map((item) => item.id === row.id ? next : item) : [next, ...tenants])
}

export function changeLocalTenant(id, action, values) {
  const tenant = tenants.find((row) => row.id === id)
  if (!tenant) throw new Error('Tenant not found.')
  if (tenant.grant?.status === 'Revoked') throw new Error('This tenant is disconnected.')
  if (action === 'resend') return reissueInvitation(tenant, values?.actor)
  if (action === 'revoke-invite') return revokeInvitation(tenant, values?.actor, values?.reason)
  const changes = {}
  if (['status', 'approve', 'grant', 'remove-user', 'delete-location', 'delete-branch', 'delete-invite', 'edit-user'].includes(action) && !values?.reason?.trim()) throw new Error('Enter a reason.')
  if (action === 'delete-invite') {
    if (!isProspect(tenant)) throw new Error('Only an invited prospect without a grant can be removed.')
    const key = 'asp-preview-removed-invites'
    const events = JSON.parse(localStorage.getItem(key) ?? sessionStorage.getItem(key) ?? '[]')
    const event = { ...audit(tenant, 'Invitation removed', tenant.status, 'Removed', values.reason, values.actor)[0], tenantId: id, target: tenant.name, resourceId: id }
    localStorage.setItem(key, JSON.stringify([event, ...events]))
    commit(tenants.filter((row) => row.id !== id))
    recordDemoChange(event, 'Tenant', tenant.name)
    return
  } else if (action === 'delete-branch') {
    const branches = tenant.branches ?? []
    const branch = branches.find((row, index) => (row.id ?? 'legacy-branch-' + index) === values.branchId)
    if (!branch) throw new Error('Branch not found.')
    if ((tenant.invoiceRecords ?? []).some((row) => row.branchId === values.branchId || row.unitId === values.branchId || row.branch === branch.name)) throw new Error('Cannot delete — invoices exist for this branch')
    changes.branches = branches.filter((row) => row !== branch)
    changes.audit = audit(tenant, 'Branch removed', branch.name, null, values.reason)
  } else if (action === 'correct' || action === 'profile') {
    changes.profile = { ...tenant.profile, ...values.profile }
    if (action === 'correct') changes.emirate = values.profile.emirate
    changes.audit = audit(tenant, action === 'correct' ? 'Address corrected' : 'Profile updated', null, values.profile)
  } else if (action === 'save-branch') {
    const branches = tenant.branches ?? []
    const old = branches.find(({ id }, index) => (id ?? 'legacy-branch-' + index) === values.branchId)
    if (values.branchId && !old) throw new Error('Branch not found.')
    if (!values.name || !['Active', 'Inactive'].includes(values.status)) throw new Error('Enter the branch name and status.')
    const { branchId, ...fields } = values
    const entry = { ...old, ...fields, id: branchId || crypto.randomUUID() }
    changes.branches = old ? branches.map((branch) => branch === old ? entry : branch) : [...branches, entry]
    changes.audit = audit(tenant, !old ? 'Branch added' : old.status !== entry.status ? 'Branch status changed' : 'Branch updated', old?.status, entry.name + ' - ' + entry.status)
  } else if (action === 'record-document') {
    if (!values?.name || !values.size) throw new Error('Select a document.')
    const record = { ...values, id: crypto.randomUUID(), uploaded: new Date().toISOString(), verification: 'Pending Verification' }
    changes.documents = [...(tenant.documents ?? []), record]
    changes.audit = audit(tenant, 'Document metadata recorded', null, values.name)
  } else if (action === 'edit-document' || action === 'delete-document') {
    const documents = tenant.documents ?? []
    const document = documents.find((row, index) => (row.id ?? 'legacy-document-' + index) === values.documentId)
    if (!document) throw new Error('Document not found.')
    if (action === 'delete-document') {
      changes.documents = documents.filter(row => row !== document)
      changes.audit = audit(tenant, 'Document removed', document.name, null)
    } else {
      if (!values.name?.trim()) throw new Error('Enter the document name.')
      const updated = { ...document, name: values.name, expiry: values.expiry, expires: undefined, expiresAt: undefined }
      changes.documents = documents.map(row => row === document ? updated : row)
      changes.audit = audit(tenant, 'Document updated', { name: document.name, expiry: document.expiresAt ?? document.expires ?? document.expiry }, { name: updated.name, expiry: updated.expiry })
    }
  } else if (action === 'branch') {
    changes.branches = [...(tenant.branches ?? []), { id: crypto.randomUUID(), name: values.name, location: values.location }]
    changes.audit = audit(tenant, 'Branch added', null, values.name)
  } else if (action === 'location' || action === 'delete-location') {
    const locations = tenant.locations ?? []
    const defaultId = tenant.profile?.defaultLocation
    if (action === 'location') {
      const entry = { id: values.locationId || crypto.randomUUID(), name: values.name, address: values.address, emirate: values.emirate }
      changes.locations = values.locationId ? locations.map((location) => location.id === entry.id ? entry : location) : [...locations, entry]
      changes.profile = { ...tenant.profile, defaultLocation: values.defaultLocation ? entry.id : defaultId === entry.id ? '' : defaultId }
      changes.audit = audit(tenant, values.locationId ? 'Location edited' : 'Location added', null, entry.name)
    } else {
      changes.locations = locations.filter(({ id }) => id !== values.locationId)
      changes.profile = { ...tenant.profile, defaultLocation: defaultId === values.locationId ? '' : defaultId }
      changes.audit = audit(tenant, 'Location removed', locations.find(({ id }) => id === values.locationId)?.name, null, values.reason, values.actor)
    }
  } else if (action === 'remove-user' || action === 'resend-user' || action === 'edit-user') {
    const user = tenant.users.find(({ id }) => id === values.userId)
    if (!user) throw new Error('User not found.')
    const lastAdmin = user.role === 'Super Admin' && tenant.users.filter((entry) => entry.role === 'Super Admin' && entry.status === 'Active').length <= 1
    if (lastAdmin && (action === 'remove-user' || (action === 'edit-user' && (values.role !== user.role || (values.expiry ?? '') !== (user.expiry ?? ''))))) throw new Error('The last Super Admin is protected.')
    if (action === 'edit-user') {
      if (!values.role || (values.role !== user.role && !['Tenant Admin', 'Invoice Creator', 'Invoice Approver', 'Accounts Payable', 'Viewer'].includes(values.role))) throw new Error('Select an eligible tenant role.')
      const updated = { ...user, role: values.role, expiry: values.expiry }
      changes.users = tenant.users.map((entry) => entry === user ? updated : entry)
      changes.audit = audit(tenant, 'User access updated', { role: user.role, expiry: user.expiry }, { role: updated.role, expiry: updated.expiry }, values.reason)
    } else {
    if (action === 'remove-user') changes.users = tenant.users.filter(({ id }) => id !== user.id)
    changes.audit = audit(tenant, action === 'remove-user' ? 'User removed' : 'User invitation resend recorded', user.email, null, values.reason, values.actor)
    }
  } else if (action === 'reauthorize') {
    if (tenant.grant?.status !== 'Revoked') throw new Error('Only revoked grants can start re-authorization.')
    changes.grant = { ...tenant.grant, status: 'Pending' }
    changes.onboardingStep = 1
    changes.onboardingProgress = 0
    changes.status = 'In Onboarding'
    changes.audit = audit(tenant, 'Re-authorization started', 'Revoked', 'Pending')
  } else if (action === 'status' || action === 'approve') {
    if (values.status === 'Active' && tenant.status === 'Suspended' && tenant.phase4?.decision && readiness(tenant,groupRecords(tenants)).remaining.length) throw new Error('Reverify the affected go-live gates before reactivation.')
    if (action === 'status' && !previewTargets(tenant).includes(values.status)) throw new Error('Select an available status.')
    if (action === 'approve' && !['Pending Approval', 'In Onboarding'].includes(tenant.status)) throw new Error('This tenant is not pending approval.')
    const next = action === 'approve' ? 'Active' : values.status
    changes.status = next
    if (next === 'Active') {
      changes.stage = 'Complete'
      if (!tenant.grant) throw new Error('Waiting for the EmaraTax appointment and grant.')
      if (tenant.grant && tenant.grant.status !== 'Active') throw new Error('An active grant is required to approve this tenant.')
    }
    changes.audit = audit(tenant, action === 'approve' ? 'Activation approved' : 'Status changed', tenant.status, changes.status, values.reason, values.actor)
  } else if (action === 'grant') {
    if (tenant.grant?.status !== 'Active') throw new Error('This grant is not active.')
    changes.grant = { ...tenant.grant, status: 'Revoked' }
    changes.audit = audit(tenant, 'Grant revoked', tenant.grant.status, 'Revoked', values.reason, values.actor)
  } else if (action === 'invite') {
    if (tenant.users.some((row) => row.email.toLowerCase() === values.email.toLowerCase())) throw new Error('This email already has a local invitation.')
    changes.users = [...tenant.users, { id: crypto.randomUUID(), name: values.name, email: values.email, role: values.role ?? 'Admin', status: 'Invited', mfa: 'Off' }]
    changes.audit = audit(tenant, 'User invitation recorded', null, values.email)
  } else if (action === 'retry') {
    changes.invoiceRecords = tenant.invoiceRecords.map((row) => row.uuid === values.invoiceId ? { ...row, ftaStatus: 'Pending' } : row)
    changes.audit = audit(tenant, 'Local FTA retry recorded', 'Failed', 'Pending', values.reason)
  }
  commit(tenants.map((row) => row.id === id ? { ...row, ...changes, updatedAt: new Date().toISOString() } : row))
  if (changes.status === 'Archived' && previewFixtures) removeArchivedMembership(tenant, values?.reason, values?.actor)
}

export function saveLocalOnboarding(id, step, values) {
  const tenant = tenants.find((row) => row.id === id)
  if (!tenant) throw new Error('Invitation not found.')
  if (step === 1) {
    const duplicate = tenants.find((row) => row.id !== id && (row.tin === values.tin || (values.trn && row.trn === values.trn)))
    if (duplicate) throw new Error((duplicate.tin === values.tin ? 'TIN' : 'TRN') + ' already belongs to ' + duplicate.name + '.')
  }
  const changes = [
    { profile: values, emirate: values.emirate }, { ...values, vatGroup: { member: values.groupMember, name: values.groupName, representativeTrn: values.representativeTrn } },
    { participantId: values.participantId }, { branches: values.branches, locations: values.locations, voluntaryIntraGroup: values.voluntaryIntraGroup, profile: { ...tenant.profile, defaultLocation: values.defaultLocation } },
  ][step] ?? {}
  commit(tenants.map((row) => row.id === id ? { ...row, ...changes, status: 'In Onboarding', stage: ['Tax details', 'Participant ID', 'Company structure', 'First users'][step], onboardingStep: step + 2, onboardingProgress: Math.round((step + 1) / 7 * 100) } : row))
}

export function submitLocalOnboarding(id) {
  const tenant = tenants.find((row) => row.id === id)
  commit(tenants.map((row) => row.id === id ? { ...row, invitationStatus: 'Converted', status: 'Pending Approval', stage: 'Pending Approval', onboardingProgress: 100, audit: audit(tenant, 'Onboarding submitted', tenant.status, 'Pending Approval') } : row))
}

export function savePreviewTenant(values, id) {
  const current = tenants.find((tenant) => tenant.id === id)
  if (!current) throw new Error('Tenant not found.')
  if (current && (current.status === 'Archived' || current.grant?.status === 'Revoked')) throw new Error('This tenant is read-only.')
  const editable = ['tradeName', 'licence', 'registeredAt', 'website', 'contactName', 'email', 'phone', 'city', 'emirate', 'address', 'postalCode']
  const fields = Object.fromEntries(editable.filter((key) => Object.hasOwn(values, key)).map((key) => [key, values[key]]))
  const profile = { ...current.profile, ...fields }
  const next = {
    ...current,
    ...(Object.hasOwn(fields, 'email') ? { email: fields.email, contactEmail: fields.email } : {}),
    ...(Object.hasOwn(fields, 'emirate') ? { emirate: fields.emirate } : {}),
    profile, updatedAt: new Date().toISOString(),
    audit: audit(current, 'Company information updated',
      Object.fromEntries(Object.keys(fields).map((key) => [key, current.profile?.[key] ?? current[key]])), fields),
  }
  commit(tenants.map((record) => record.id === id ? next : record))
  return next
}

export function registerOnboarding({ name, email, inviteId, referral }) {
  if (!name.trim() || !email.trim()) throw new Error('Enter your name and business email.')
  const normalized = email.trim().toLowerCase()
  const invited = inviteId && tenants.find(({ invitation }) => invitation?.id === inviteId)
  if (inviteId && (!invited || invitationStatus(invited.invitation) !== 'Sent' || invited.invitation.email.toLowerCase() !== normalized)) throw new Error('This invitation is unavailable.')
  const matches = tenants.filter((row) => !row.sample && [row.email, row.contactEmail, row.onboarding?.email].some((value) => value?.toLowerCase() === normalized))
  if (!invited && matches.length > 1) throw new Error('This email matches multiple tenants. Contact support.')
  const existing = invited || matches[0]
  if (referral) {
    if (!referral.reference?.trim() || !referral.evidence?.trim()) throw new Error('Enter the appointment reference and evidence reference.')
    if (tenants.some((row) => row.onboarding?.appointment?.reference.toLowerCase() === referral.reference.trim().toLowerCase())) throw new Error('This appointment reference is already recorded.')
    if (existing?.onboarding?.status && !['Draft', 'Submitted', 'Under Review', 'Action Required'].includes(existing.onboarding.status)) throw new Error('This tenant already has an application in review or completed.')
    if (existing?.onboarding?.appointment) throw new Error('This tenant already has an appointment on file.')
  }
  if (existing && !invited && !referral && ['Sent', 'Revoked', 'Expired'].includes(existing.invitation && invitationStatus(existing.invitation))) throw new Error('Use an active invitation or contact support.')
  if (existing && (['Archived', 'Suspended'].includes(existing.status) || existing.grant?.status === 'Revoked')) throw new Error('This tenant cannot register for onboarding.')
  const now = new Date().toISOString()
  const tenant = existing ?? { id: crypto.randomUUID(), name, email: normalized, status: 'In Onboarding', joinedAt: now, source: referral ? 'EmaraTax' : 'Self-Registration', users: [], invoiceRecords: [], certificates: [], audit: [] }
  let application = tenant.onboarding ?? { id: crypto.randomUUID(), email: normalized, name, source: invited ? 'Invitation' : 'Self-Registration', status: 'Draft', draft: { company: { ...tenant.profile, name: existing ? tenant.legalName ?? tenant.name : '', type: tenant.type, parentId: tenant.parentId, emirate: tenant.emirate }, tax: { trn: tenant.trn, tin: tenant.tin, vat: typeof tenant.vatRegistered === 'boolean' ? tenant.vatRegistered ? 'Registered' : 'Not Registered' : '', vatEffective: tenant.vatEffective, groupName: tenant.vatGroup?.name }, structure: { branches: tenant.branches }, network: { participant: tenant.participantId }, admin: { name, email: normalized } }, events: [] }
  if (referral) {
    application = { ...application, source: emaraTaxSource,
      appointment: { reference: referral.reference.trim(), evidence: referral.evidence.trim(), recordedAt: now },
      draft: { ...application.draft, company: { ...application.draft.company, name: application.draft.company?.name || name } },
      events: [{ id: crypto.randomUUID(), at: now, actor: 'Preview Super Admin', action: 'EmaraTax appointment evidence recorded', reason: referral.reference.trim() }, ...application.events] }
  }
  const invitation = invited ? { ...tenant.invitation, status: 'Accepted', acceptedAt: now, firstUserRoles: ['Tenant Admin'] } : tenant.invitation
  const next = { ...tenant, invitation, onboarding: application, ...(invited ? { invitationStatus: 'Converted' } : {}), ...(tenant.status === 'Invited' ? { status: 'In Onboarding' } : {}) }
  commit(existing ? tenants.map((row) => row.id === tenant.id ? next : row) : [next, ...tenants])
  return application.id
}

function updateOnboarding(id, change) {
  const tenant = tenants.find((row) => row.onboarding?.id === id)
  if (!tenant) throw new Error('Application not found.')
  const next = change(tenant, tenant.onboarding)
  commit(tenants.map((row) => row.id === tenant.id ? next : row))
}

export function saveApplicationDraft(id, draft, submit = false) {
  updateOnboarding(id, (tenant, application) => {
    if (!['Draft', 'Action Required'].includes(application.status)) throw new Error('This application is read-only.')
    const corrected = application.status === 'Action Required'
    const allowed = new Set((application.corrections ?? []).map(({ section }) => section))
    const accepted = corrected ? { ...application.draft, ...Object.fromEntries(Object.entries(draft).filter(([key]) => allowed.has(key))) } : draft
    const company = accepted.company ?? {}
    if (submit) {
      const issue = submissionProblem(accepted) || tenantDraftProblem(tenants, { ...company, trn: accepted.tax?.trn, tin: accepted.tax?.tin }, tenant)
      if (issue) throw new Error(issue)
      if (corrected && application.corrections.some(({ section, documentId, before }) => JSON.stringify(documentId ? accepted.documents?.[documentId] : accepted[section]) === before)) throw new Error('Update each requested section or document before resubmitting.')
      if (!tenantTypes.includes(company.type) || (company.type === 'Subsidiary' && company.parentId && !eligibleParents(tenants, tenant.id).some(({ id }) => id === company.parentId))) throw new Error('Select an eligible parent company.')
      if (tenant.type && (company.type !== tenant.type || (company.type === 'Subsidiary' && (company.parentId ?? '') !== (tenant.parentId ?? '')))) throw new Error('Keep the established tenant relationship.')
    }
    const now = new Date().toISOString()
    const submitted = submit ? { status: 'Submitted', submittedAt: now, corrections: [], events: [{ id: crypto.randomUUID(), at: now, actor: application.email, action: corrected ? 'Application resubmitted' : 'Application submitted' }, ...application.events] } : {}
    const documents = submit ? Object.fromEntries(Object.entries(accepted.documents ?? {}).map(([key,doc]) => [key, doc.status === 'Uploaded' ? { ...doc, status: 'Pending Review', verification: 'Pending Review' } : doc])) : accepted.documents
    return { ...tenant, onboarding: { ...application, draft: { ...accepted, documents }, ...submitted } }
  })
}

export function reviewApplication(id, action, { reason = '', agreement = '', confirmed, section, documentId, actor = 'Preview Super Admin' } = {}) {
  updateOnboarding(id, (tenant, application) => {
    const draft = application.draft
    const next = { ...application }
    let changes = {}
    if (action === 'Review appointment evidence') {
      if (!application.appointment || !['Draft', 'Submitted', 'Under Review', 'Action Required'].includes(application.status)) throw new Error('This appointment is unavailable for review.')
      if (confirmed !== 'on' || !reason.trim() || !agreement.trim()) throw new Error('Confirm the appointment match and enter the review note and agreement reference.')
      next.appointment = { ...application.appointment, reviewedAt: new Date().toISOString(), reviewer: actor, agreement: agreement.trim(), reviewNote: reason.trim() }
    } else if (!reviewable(application)) throw new Error('This application is unavailable for review.')
    else if (action === 'Start review') { next.status = 'Under Review'; next.reviewer = actor }
    else if (action === 'Approve application') {
      const problem = appointmentBlocker(application) || submissionProblem(draft)
      if (problem || requiredDocuments(draft).some(([key]) => draft.documents[key].status !== 'Verified') || application.corrections?.length) throw new Error(problem || 'Resolve correction requests and verify required documents.')
      const { company, tax, structure } = draft
      const duplicate = tenantDraftProblem(tenants, { ...company, trn: tax.trn, tin: tax.tin }, tenant)
      if (duplicate) throw new Error(duplicate)
      if (company.type === 'Subsidiary' && company.parentId && !eligibleParents(tenants, tenant.id).some(({ id }) => id === company.parentId)) throw new Error('The selected parent is no longer eligible.')
      changes = { name: company.name, legalName: company.name, type: company.type, parentId: company.type === 'Subsidiary' ? company.parentId : '', country: 'AE', emirate: company.emirate, legalEntityId: tenant.legalEntityId ?? crypto.randomUUID(),
        profile: { ...tenant.profile, ...company }, trn: tax.trn, tin: tax.tin, vatRegistered: tax.vat === 'Registered', vatEffective: tax.vatEffective, vatGroup: { ...tenant.vatGroup, name: tax.groupName, member: Boolean(tax.groupName) }, branches: structure.branches ?? [], documents: Object.values(draft.documents), status: tenant.status === 'Active' ? 'Active' : 'Pending Approval', stage: 'Setup Pending' }
      next.status = setupPending
    } else if (action === 'Reject application' || action === 'Request changes' || action === 'Request replacement' || action === 'Reject document') {
      if (!reason.trim()) throw new Error('Enter a reason.')
      if (action === 'Reject application') { next.status = 'Rejected'; next.rejection = reason }
      else if (action === 'Reject document') {
        const doc = draft.documents?.[documentId]
        if (!doc) throw new Error('Document not found.')
        next.draft = { ...draft, documents: { ...draft.documents, [documentId]: { ...doc, status: 'Rejected', reason } } }
      } else {
        next.status = 'Action Required'
        next.corrections = [...(application.corrections ?? []), { section, documentId, reason, before: JSON.stringify(documentId ? draft.documents?.[documentId] : draft[section]) }]
        if (action === 'Request replacement' && draft.documents?.[documentId]) {
          const rejected = { ...draft.documents[documentId], status: 'Rejected', verification: 'Rejected', reason }
          next.draft = { ...draft, documents: { ...draft.documents, [documentId]: rejected } }
          next.corrections.at(-1).before = JSON.stringify(rejected)
        }
      }
    } else if (action === 'Verify document') {
      const doc = draft.documents?.[documentId]
      if (!doc || !['Pending Review', 'Uploaded'].includes(doc.status)) throw new Error('Select a document awaiting review.')
      next.draft = { ...draft, documents: { ...draft.documents, [documentId]: { ...doc, status: 'Verified', verification: 'Verified (preview)', reason: '' } } }
    } else throw new Error('Unknown action.')
    next.events = [{ id: crypto.randomUUID(), at: new Date().toISOString(), actor, action, reason, documentId }, ...application.events]
    return { ...tenant, ...changes, updatedAt: new Date().toISOString(), onboarding: next }
  })
}

function reissueInvitation(tenant, actor = 'Preview Super Admin') {
  const now = Date.now()
  const window = invitationWindow(tenant, now)
  if (window.cooling) throw new Error(resendWaitMessage)
  if (tenant.status !== 'Invited' || !window.replaceable || tenant.invitation?.status === 'Accepted') throw new Error('Only an expired or revoked invitation can be resent.')
  const email = tenant.invitation?.email ?? tenant.contactEmail ?? tenant.email
  if (!email) throw new Error('This invitation has no business email.')
  const sentAt = new Date(now).toISOString()
  const invitation = { ...tenant.invitation, id: crypto.randomUUID(), email, status: 'Sent', sentAt,
    lastResentAt: sentAt, expiresAt: new Date(now + inviteLifetime()).toISOString(), firstUserRoles: tenant.invitation?.firstUserRoles ?? ['Tenant Admin'] }
  const events = audit(tenant, 'Invitation resend recorded', { 'Link sent at': tenant.invitation?.sentAt }, { 'Link sent at': sentAt, email }, 'Invite resent to ' + email + ' by ' + actor, actor)
  commit(tenants.map(row => row.id === tenant.id ? { ...row, invitation, invitationStatus: 'Pending', inviteExpiresAt: invitation.expiresAt, audit: events } : row))
}

function revokeInvitation(tenant, actor = 'Preview Super Admin', reason = '') {
  const window = invitationWindow(tenant)
  if (tenant.status !== 'Invited' || window.revoked || tenant.invitation?.status === 'Accepted') throw new Error('This invitation cannot be revoked.')
  const invitation = tenant.invitation ? { ...tenant.invitation, status: 'Revoked' } : undefined
  const events = audit(tenant, 'Invitation revoked', window.expired ? 'Expired' : 'Sent', 'Revoked', reason, actor)
  commit(tenants.map(row => row.id === tenant.id ? { ...row, invitation, invitationStatus: 'Revoked', audit: events } : row))
}

export function manageOnboardingInvitation(id, action, reason = '') {
  const tenant = tenants.find((row) => row.invitation?.id === id)
  if (!tenant) throw new Error('Invitation not found.')
  if (action === 'Resend') return reissueInvitation(tenant)
  if (action === 'Revoke') return revokeInvitation(tenant, undefined, reason)
  throw new Error('Unsupported invitation action.')
}

export function updatePhase4(id, action, input) {
  if (!previewFixtures || sessionStorage.getItem('asp-demo-session') !== 'active') throw new Error('This action requires the Super Admin preview.')
  const tenant = tenants.find((row) => row.id === id)
  if (!tenant?.legalEntityId || ['Archived','Invited'].includes(tenant.status) || tenant.grant?.status === 'Revoked') throw new Error('Select an eligible legal entity.')
  const { reason, evidence } = input
  if (!reason?.trim() || !evidence?.trim()) throw new Error('Enter a reason and evidence reference.')
  const now = new Date().toISOString()
  const actor = 'Preview Super Admin'
  const phase4 = { ...tenant.phase4 }
  const groups = groupRecords(tenants)
  let changes = {}
  let before, after
  if (action === 'Update tax profile') {
    const { trn,tin,registration,registrationType,effectiveFrom,effectiveTo,groupReference } = input
    if ((trn && !/^\d{15}$/.test(trn)) || (tin && !/^\d{10}$/.test(tin))) throw new Error('Enter a 15-digit TRN and 10-digit TIN where applicable.')
    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) throw new Error('The end date must follow the effective date.')
    before = taxProfile(tenant)
    phase4.tax = after = { trn,tin,registration,registrationType,effectiveFrom,effectiveTo,groupReference,verification:'Pending',reverify:true,evidence }
    changes = { trn,tin,vatRegistered: registration === 'Registered' ? true : ['Not registered','Not Applicable'].includes(registration) ? false : undefined, vatEffective:effectiveFrom }
  } else if (action === 'Review tax evidence' || action === 'Request reverification') {
    before = taxProfile(tenant)
    const verification = action === 'Request reverification' ? 'Pending' : input.verification
    if (!verificationStatuses.includes(verification)) throw new Error('Select a review status.')
    if (verification === 'Verified' && before.registration === 'Registered' && !before.trn) throw new Error('The registered tax profile needs its TRN before review.')
    phase4.tax = after = { ...before,verification,reverify:verification !== 'Verified',reviewedAt:now,reviewer:actor,source:'Manual preview review',result:reason,evidence }
  } else if (action === 'Create Tax Group') {
    const reference = input.reference?.trim()
    if (!input.name?.trim() || !input.effectiveFrom) throw new Error('Enter the group name and effective date.')
    if (!reference || groups.some((group) => group.reference.toLowerCase() === reference.toLowerCase())) throw new Error('Enter a unique Tax Group reference.')
    if (!taxProfile(tenant).tin) throw new Error('The representative needs its own TIN.')
    if (groups.some(group=>group.members.some(member=>member.tenantId===id&&(!member.end||input.effectiveFrom<=member.end)))) throw new Error('This entity already belongs to a current Tax Group.')
    after = { id:crypto.randomUUID(),reference,name:input.name,representativeId:id,effectiveFrom:input.effectiveFrom,evidence,verification:'Pending',
      members:[{id:crypto.randomUUID(),tenantId:id,start:input.effectiveFrom,evidence}] }
    phase4.groups = [...(phase4.groups ?? []),after]
  } else if (['Add Tax Group member','End Tax Group membership','Review Tax Group'].includes(action)) {
    const group = phase4.groups?.find((row)=>row.id===input.groupId)
    if (!group) throw new Error('Tax Group is unavailable.')
    before = group
    if (action === 'Add Tax Group member') {
      const member = tenants.find((row)=>row.id===input.memberId)
      if (!member?.legalEntityId || !taxProfile(member).tin || ['Archived','Invited'].includes(member.status) || member.grant?.status === 'Revoked' || !input.effectiveFrom || input.effectiveFrom < group.effectiveFrom) throw new Error('Select an eligible entity with its own TIN and a valid effective date.')
      if (groups.some((record)=>record.members.some((entry)=>entry.tenantId===member.id&&(!entry.end || input.effectiveFrom <= entry.end)))) throw new Error('The membership period overlaps an existing Tax Group membership.')
      after = { ...group,verification:'Pending',members:[...group.members,{id:crypto.randomUUID(),tenantId:member.id,start:input.effectiveFrom,evidence}] }
    } else if (action === 'End Tax Group membership') {
      const member = group.members.find((entry)=>entry.id===input.membershipId)
      if (!member || group.representativeId===member.tenantId || member.end || !input.effectiveTo || input.effectiveTo < member.start) throw new Error('Select an active member and a valid end date.')
      after = { ...group,verification:'Pending',members:group.members.map((entry)=>entry===member?{...entry,end:input.effectiveTo,endEvidence:evidence}:entry) }
    } else {
      if (!verificationStatuses.includes(input.verification)) throw new Error('Select a verification status.')
      after = { ...group,verification:input.verification,reviewedAt:now,reviewer:actor,source:'Manual preview review',evidence }
    }
    phase4.groups = phase4.groups.map((row)=>row===group?after:row)
  } else if (action === 'Record participant' || action === 'Record metadata check') {
    const { environment } = input
    if (!environments.includes(environment)) throw new Error('Choose an environment.')
    before = phase4.participants?.[environment]
    if (action === 'Record participant') {
      const { identifier,scheme,registration,activation,registeredAt,accessPoint } = input
      if (!identifier?.trim() || !scheme?.trim()) throw new Error('Enter the assigned identifier and scheme.')
      if (tenants.some(row=>row.id!==id && row.phase4?.participants?.[environment]?.identifier?.toLowerCase()===identifier.toLowerCase())) throw new Error('This identifier is already assigned in the selected environment.')
      after = { ...(before?.identifier === identifier && before.scheme === scheme ? before : {}),identifier,scheme,registration,activation,registeredAt,accessPoint,environment,evidence }
    } else {
      if (!before) throw new Error('Record a participant first.')
      const { smp,expected,metadata,documents,processes,endpoint,endpointStatus,certificate,certificateStatus,certificateExpiry } = input
      if (smp==='Verified' && (!metadata || !documents || !processes || expected!=='Confirmed')) throw new Error('Confirm the expected participant and record metadata, document and process references.')
      if (endpointStatus==='Verified' && !endpoint) throw new Error('Enter the endpoint reference.')
      if (certificateStatus==='Valid' && (!certificate || !certificateExpiry || Date.parse(certificateExpiry + 'T23:59:59Z') < Date.now())) throw new Error('Record a certificate reference and a valid expiry date.')
      after = { ...before,smp,expected,metadata,documents,processes,endpoint,endpointStatus,certificate,certificateStatus,certificateExpiry,lastChecked:now,evidence }
    }
    phase4.participants = { ...phase4.participants,[environment]:after }
  } else if (action === 'Review gate' || action === 'Approve go-live') {
    if (!approved(tenant)) throw new Error('An approved onboarding application is required.')
    if (action === 'Approve go-live') {
      if (tenant.status!=='Pending Approval' || readiness(tenant,groups).remaining.length) throw new Error('Resolve all mandatory gates before activation.')
      if (input.confirmed!=='on') throw new Error('Confirm the final go-live decision.')
      phase4.decision = after = { actor,at:now,reason,evidence,participant:production(tenant).identifier }
      changes = { status:'Active', stage:'Complete' }
    } else {
      if (!gates.some(([key])=>key===input.gate) || !gateStatuses.includes(input.status)) throw new Error('Select a valid gate decision.')
      const blocker = gateBlocker(tenant,input.gate,groups)
      if (input.status==='Passed' && blocker) throw new Error(blocker)
      before = phase4.gates?.[input.gate]
      const methods = input.gate==='integration' ? [...new Set(input.methods ?? [])].filter(method=>integrationMethods.includes(method)) : undefined
      if (input.gate==='integration' && input.status==='Passed' && !methods.length) throw new Error('Select at least one applicable integration method reviewed.')
      after = { status:input.status,reason,evidence,actor,at:now,requiredAction:input.requiredAction,methods }
      if (['Failed','Blocked'].includes(input.status) && !input.requiredAction?.trim()) throw new Error('Enter the required corrective action.')
      phase4.gates = { ...phase4.gates,[input.gate]:after }
    }
  } else throw new Error('Unknown Phase 4 action.')
  const invalidated = action === 'Update tax profile' || action === 'Request reverification' ? ['tax'] :
    ['Record participant','Record metadata check'].includes(action) && input.environment === 'Production' ? ['participant','technical','invoice','reporting','integration'] : []
  if (invalidated.length && phase4.gates) phase4.gates = Object.fromEntries(Object.entries(phase4.gates).filter(([key]) => !invalidated.includes(key)))
  phase4.history = [{ id:crypto.randomUUID(),action: input.gate ? action + ' ? ' + gates.find(([key])=>key===input.gate)?.[1] : action,before,after,actor,at:now,reason,evidence },...(phase4.history ?? [])]
  const membershipChanged = ['Create Tax Group','Add Tax Group member','End Tax Group membership','Review Tax Group'].includes(action)
  const affected = new Set(membershipChanged ? after.members.filter(currentMembershipEntry => currentMembership(currentMembershipEntry) || currentMembershipEntry.id === input.membershipId).map(member => member.tenantId) : [])
  commit(tenants.map(row=>{
    const next = row.id===id ? { ...row,...changes,phase4,updatedAt:now } : row
    if (!affected.has(row.id) || !next.phase4?.gates?.tax) return next
    const { tax:previous, ...gates } = next.phase4.gates
    return { ...next, phase4:{ ...next.phase4,gates } }
  }))
}
