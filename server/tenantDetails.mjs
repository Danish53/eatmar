import { platformSettings } from './platformSettings.mjs'
import { inviteDuration } from '../src/features/users/platformSettingsModel.js'
import { changedFields } from '../src/features/users/auditModel.js'
import { auditContext } from './securityAudit.mjs'
import { randomUUID } from 'node:crypto'
import { demoApprover, emirates, emirateCodes, legalTypes } from '../src/features/tenants/model.js'

function named(value) {
  return typeof value === 'string' && Boolean(value.trim()) && !/^(?:test|demo|dummy|sample|placeholder|none|n\/?a|tbd|unknown|[-\s]+)(?:\s+\d+)?$/i.test(value.trim())
}

export function validateCompany(data) {
  if (['name', 'licence', 'address', 'contact'].some((key) => !named(data[key]))) return 'Enter real company and contact details.'
  if (!/^\S+@[^\s@]+\.\S+$/.test(data.contactEmail ?? '') || !/^\+?[\d ()-]{7,20}$/.test(data.phone ?? '')) return 'Enter a contact email and phone number.'
  const normalized = data.address.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  const words = ' ' + normalized + ' '
  const matches = emirates.filter((emirate) => words.includes(' ' + emirate.toLowerCase() + ' ') || words.includes(' ' + emirateCodes[emirate].toLowerCase() + ' '))
  // if (!emirates.includes(data.emirate) || !matches.includes(data.emirate) || matches.some((value) => value !== data.emirate)) return 'Include the selected emirate in the registered address.'
  return ''
}

export function validateRegistration(data) {
  if (!legalTypes.includes(data.legalType) || !named(data.legalId) || !named(data.authority)) return 'Enter the legal registration type, ID and issuing authority.'
  return ''
}

export function addEvent(tenant, action, before, after, reason = '') {
  if (!changedFields(before, after).length) return
  const { actor, actorEmail, actorId, actorRole, requestId } = auditContext()
  tenant.audit.unshift(Object.freeze({
    id: randomUUID(), action, before: structuredClone(before), after: structuredClone(after), reason,
    actor, actorEmail, actorId, actorRole, requestId, resourceId: tenant.id, at: new Date().toISOString(),
  }))
}

export function issueInvite(tenant, resend = false) {
  const previous = tenant.adminInvite
  if (resend && (tenant.status === 'Archived' || previous?.status !== 'Pending')) throw new Error('Only pending invitations for non-archived tenants can be resent.')
  tenant.adminInvite = { email: previous?.email ?? tenant.adminEmail, status: 'Pending', expires: new Date(Date.now() + inviteDuration(platformSettings())).toISOString() }
  addEvent(tenant, resend ? 'Invite resent' : 'Invite issued', previous ?? null, tenant.adminInvite)
}

export function requireInvoiceEligibility(tenant, data) {
  if (tenant.status !== 'Active') throw new Error('Only active tenants can send or receive new invoices.')
  if (!['AR', 'AP'].includes(data.direction)) throw new Error('Choose an invoice direction.')
  const normalize = (value) => typeof value === 'string' ? value.trim().replace(/^0235:/, '0235') : ''
  const seller = normalize(data.sellerParticipant)
  const buyer = normalize(data.buyerParticipant)
  if (!/^0235\d{10}$/.test(seller) || !/^0235\d{10}$/.test(buyer)) throw new Error('Both Participant IDs are required.')
  if (seller === buyer) throw new Error('Seller and buyer Participant IDs must differ.')
  if ((data.direction === 'AR' ? seller : buyer) !== normalize(tenant.participant)) throw new Error('The invoice does not belong to this tenant.')
}

function anniversary(date, year) {
  const month = date.getUTCMonth()
  const day = Math.min(date.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate())
  return new Date(Date.UTC(year, month, day))
}

export function tenantSnapshot(tenant) {
  const signed = new Date(tenant.agreementSignedAt ?? tenant.joined)
  const now = new Date()
  const year = now.getUTCFullYear()
  const startYear = anniversary(signed, year) > now ? year - 1 : year
  const start = anniversary(signed, startYear)
  const reset = anniversary(signed, startYear + 1)
  const usage = { limit: 100, sent: 0, received: 0, reset: reset.toISOString() }
  for (const invoice of tenant.invoiceRecords) {
    const issued = new Date(invoice.issued)
    if (issued >= start && issued < reset && issued <= now) usage[invoice.direction === 'AR' ? 'sent' : 'received']++
  }
  usage.overage = Math.max(0, usage.sent + usage.received - usage.limit)
  return { ...tenant, usage }
}


