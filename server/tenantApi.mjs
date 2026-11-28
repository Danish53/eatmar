import { auditRequest, bindAuditActor, bindAuditTenant } from './securityAudit.mjs'
import { demoApprover, emirates, participantId, plans, statuses, steps, tenantPageSizes, validateTax } from '../src/features/tenants/model.js'

import { addUnit, companyTree, deactivateLocation, seedCompanyStructure } from './companyStructure.mjs'

import { addEvent, issueInvite, requireInvoiceEligibility, tenantSnapshot, validateCompany, validateRegistration } from './tenantDetails.mjs'

import { organizationProfile, saveOrganization } from './organizationProfile.mjs'

import { serverInstance } from './userApi.mjs'
import { authenticate, authorizeTenantApi, canReadInvoiceHistory, inviteTenantAdministrator, registerWorkspace, requireRecentMfa, seedWorkspaceUsers } from './userStore.mjs'

const names = ['Al Noor Trading', 'Gulf Horizon', 'Marina Logistics', 'Oasis Retail', 'Crescent Foods', 'Palm Line', 'Emirates Supply', 'Dune Materials', 'Harbour Goods', 'Falcon Freight', 'Atlas Retail', 'Cedar Services']
const tenants = names.map((name, index) => {
  const number = index + 1
  const tin = String(2000000000 + number)
  const status = ['Active', 'In Onboarding', 'In Onboarding', 'In Onboarding', 'Active', 'Suspended', 'Active', 'Active', 'Active', 'Archived', 'Active', 'Active'][index]
  const email = 'admin@' + name.toLowerCase().replaceAll(' ', '-') + '.example'
  const invoices = status === 'In Onboarding' ? 0 : number * 19
  const invoiceRecords = Array.from({ length: invoices }, (_, i) => ({
    uuid: globalThis.crypto.randomUUID(), direction: i % 2 ? 'AP' : 'AR', delivery: 'Delivered', fta: i % 5 ? 'Reported' : 'Pending',
    peppolMessageId: 'MSG-' + number + '-' + i, ftaReference: i % 5 ? 'TDD-' + number + '-' + i : '',
    issued: new Date().toISOString(),
  }))
  return {
    id: 'tenant-' + number, name: name + ' LLC', email, contactEmail: email, phone: '+971 4 555 ' + (1000 + number),
    contact: 'Company administrator', licence: 'TL-' + (91000 + number), address: 'Business district, ' + emirates[index % emirates.length], legalType: 'TL', legalId: 'TL-' + (91000 + number), authority: 'Licensing authority',
    emirate: emirates[index % emirates.length], plan: plans[index % plans.length], status,
    trn: String(1000000000000 + number) + '03', tin, participant: participantId(tin),
    stage: status === 'In Onboarding' ? steps[index] : 'Complete', overdue: [1, 2, 3].includes(index),
    invoices, invoiceRecords,
    entitlements: { 'invoices:send': true, 'invoices:receive': true },
    joined: '2026-10-' + String(number).padStart(2, '0'),
    structure: [], audit: [], agreementSignedAt: '2026-10-' + String(number).padStart(2, '0'),
    users: status === 'In Onboarding' ? [] : [{ id: 'admin-' + number, email, role: 'Tenant administrator', mfa: 'Enabled', expires: null }],
    certificates: number === 1 ? [{ id: 'cert-1', name: 'Peppol signing certificate', expires: '2027-10-01' }] : [],
    adminInvite: { email, status: status === 'In Onboarding' ? 'Pending' : 'Accepted', expires: status === 'In Onboarding' ? new Date(Date.now() + 7 * 86_400_000).toISOString() : null },
    smp: { status: status === 'In Onboarding' ? 'Not published' : 'Published (sample)', registeredAt: status === 'In Onboarding' ? null : '2026-10-01' },
  }
})

seedCompanyStructure(tenants)
tenants.forEach(seedWorkspaceUsers)

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

async function readBody(request, limit = 32000) {
  let body = ''
  for await (const chunk of request) {
    body += chunk
    if (body.length > limit) throw new Error('Request is too large.')
  }
  const data = JSON.parse(body)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid request.')
  return data
}

function companyLinks() {
  const parentByChild = new Map()

  const byTin = new Map(tenants.map((tenant) => [tenant.tin, tenant]))
  for (const parent of tenants) {
    for (const link of parent.structure) {
      const id = link.tenantId ?? byTin.get(link.tin)?.id
      if (!id) continue
      if (!parentByChild.has(id) || link.type === 'Subsidiary') parentByChild.set(id, { parent, link })

    }
  }
  const subsidiaryCounts = new Map()
  for (const { parent } of parentByChild.values()) subsidiaryCounts.set(parent.id, (subsidiaryCounts.get(parent.id) ?? 0) + 1)
  return { parentByChild, subsidiaryCounts }
}

function companyType(tenant, links) {
  return links.parentByChild.has(tenant.id) ? 'Subsidiary Company' : 'Parent Company'
}

function eligibleParent(tenant, links) {
  return tenant.status !== 'Archived' && companyType(tenant, links) === 'Parent Company'
}

function listTenants(params) {
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const status = params.get('status') === 'Onboarding' ? 'In Onboarding' : params.get('status')
  const filters = { status, emirate: params.get('emirate'), plan: params.get('plan'), stage: params.get('stage') }
  const companyView = params.get('companyView') === 'independent' ? 'parent' : params.get('companyView')
  const links = companyLinks()
  const companyViews = { parent: 'Parent Company', subsidiary: 'Subsidiary Company' }
  const parentId = params.get('parentId')
  const matches = tenants.filter((tenant) =>
    (!Object.hasOwn(companyViews, companyView) || companyViews[companyView] === companyType(tenant, links)) &&
    (!parentId || links.parentByChild.get(tenant.id)?.parent.id === parentId && companyType(tenant, links) === 'Subsidiary Company') &&
    (params.get('eligibleParent') !== '1' || eligibleParent(tenant, links)) &&
    tenant.id !== params.get('excludeId') &&
    Object.entries(filters).every(([key, value]) => !value || tenant[key] === value) &&
    (params.get('overdue') !== '1' || tenant.overdue && tenant.status === 'In Onboarding') &&
    (!q || [tenant.id, tenant.name, tenant.email, tenant.contactEmail, tenant.adminInvite?.email, tenant.trn, tenant.tin, tenant.participant, tenant.participant.replace(':', ''), tenant.companyCode, links.parentByChild.get(tenant.id)?.parent.name, links.parentByChild.get(tenant.id)?.parent.id].some((value) => value?.toLowerCase().includes(q))),
  )
  const requestedSize = Number(params.get('pageSize'))
  const pageSize = tenantPageSizes.includes(requestedSize) ? requestedSize : tenantPageSizes[0]
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page'))) || 1))
  return { rows: matches.slice((page - 1) * pageSize, page * pageSize).map(({ id, name, email, contactEmail, trn, tin, participant, emirate, stage, status, plan, invoices, joined, adminInvite, companyCode }) => ({ ...companyFacts({ id, status }, links), id, name, companyCode, email, contactEmail, trn, tin, participant, emirate, stage, status, plan, invoices, joined, inviteStatus: adminInvite?.status })), total: matches.length, page, pages, pageSize }
}

function companyFacts(tenant, links = companyLinks()) {
  const parent = links.parentByChild.get(tenant.id)?.parent
  return {
    companyType: companyType(tenant, links),
    subsidiaryCount: links.subsidiaryCounts.get(tenant.id) ?? 0,
    parentCompany: parent ? { id: parent.id, name: parent.name } : null,
    canOwnSubsidiaries: eligibleParent(tenant, links),
  }
}

function taxError(data, current) {
  const formatError = validateTax(data)
  if (formatError) return formatError
  const matchingTin = tenants.find((tenant) => tenant !== current && tenant.tin === data.tin)
  if (matchingTin) return 'TIN is already registered to ' + matchingTin.name + '.'
  const matchingTrn = data.vat && tenants.find((tenant) => tenant !== current && tenant.trn === data.trn)
  return matchingTrn ? 'TRN is already registered to ' + matchingTrn.name + '.' : ''
}

function audit(tenant, next, reason) {
  addEvent(tenant, 'Status changed', tenant.status, next, reason)
  tenant.status = next
}

function resolveStructure(items) {
  if (!Array.isArray(items)) throw new Error('Invalid company structure.')
  return items.map((item) => {
    if (item?.type === 'Subsidiary') throw new Error('Link existing subsidiaries from Company Structure.')
    if (!item || !['Branch', 'Location'].includes(item.type) || typeof item.name !== 'string' || !item.name.trim()) {
      throw new Error('Each branch or location needs a name.')
    }
    return { id: globalThis.crypto.randomUUID(), type: item.type, name: item.name.trim() }
  })
}

function containsCompany(tenant, id) {
  if (!id) return false
  const visited = new Set()
  companyTree(tenant, tenants, visited)
  return visited.has(id)
}

function tenantDetail(tenant, actor) {
  const groupParents = tenants.flatMap((parent) => parent.structure.filter((unit) =>
    unit.tenantId === tenant.id || unit.tin === tenant.tin,
  ).map((unit) => ({ id: parent.id, name: parent.name, type: unit.type })))
  const snapshot = tenantSnapshot(tenant)
  const invoiceRecords = snapshot.invoiceRecords.filter(({ direction }) => canReadInvoiceHistory(actor, tenant.id, direction))
  return { ...snapshot, ...companyFacts(tenant), invoiceRecords, groupParents, profile: organizationProfile(tenant) }
}

function getGroupParent(groupLink) {
  if (!groupLink) return null
  const parent = tenants.find((tenant) => tenant.id === groupLink.parentId)
  const links = companyLinks()
  if (!parent || parent.status === 'Archived' || links.parentByChild.has(parent.id) ||
      !['Subsidiary', 'Sub-tenant'].includes(groupLink.type) || groupLink.type === 'Subsidiary' && !eligibleParent(parent, links)) {
    throw new Error('Choose an available parent company and relationship.')
  }
  return parent
}

function readOnboardingDetails(input) {
  const fields = ['city', 'building', 'street', 'postalCode', 'legalJurisdiction', 'legalInformation', 'freeZone', 'vatScheme', 'fax', 'sellerIdentifier', 'sellerScheme']
  const details = Object.fromEntries(fields.map((key) => {
    const value = input?.[key] ?? ''
    if (typeof value !== 'string' || value.trim().length > 250) throw new Error('One or more organization fields are invalid.')
    return [key, value.trim()]
  }))
  if (!details.city || !details.vatScheme || !['Yes', 'No'].includes(details.freeZone)) throw new Error('Enter the city, VAT scheme and Free Zone status.')
  return { ...details, country: 'United Arab Emirates' }
}

async function saveOnboarding(data, current, createOnly) {
  if (current && (current.status !== 'In Onboarding' || !tenants.includes(current))) throw new Error('Tenant is no longer in onboarding.')
  const tax = taxError(data, current)
  if (tax) throw new Error(tax)

  const masterError = validateCompany(data) || validateRegistration(data)
  if (masterError) throw new Error(masterError)
  const required = ['name', 'licence', 'address', 'contact', 'email']
  if (required.some((key) => typeof data[key] !== 'string' || !data[key].trim()) ||
      !emirates.includes(data.emirate) || !plans.includes(data.plan) || !/^\S+@[^\s@]+\.\S+$/.test(data.email)) {
    throw new Error('Complete the company, invitation and approval details.')
  }
  if (!data.participantConfirmed || (!createOnly && (!data.registrationConfirmed || !data.approved || typeof data.reason !== 'string' || !data.reason.trim()))) {
    throw new Error('Confirm the Participant ID, demo registration and activation approval.')
  }
  if (current && data.groupLink) throw new Error('Only a new tenant can be added through this group flow.')
  const parent = getGroupParent(data.groupLink)
  const structure = [...(current?.structure ?? []), ...resolveStructure(data.structure)]

  const { name, email, contact, licence, address, emirate, plan, trn, tin } = data
  const adminName = data.adminName ?? current?.adminName ?? contact
  if (typeof adminName !== 'string' || !adminName.trim() || adminName.trim().length > 250) throw new Error('Enter the first tenant administrator’s full name.')
  const tenant = {
    id: current?.id ?? globalThis.crypto.randomUUID(), name: name.trim(), email: email.trim(), contact: contact.trim(),
    licence: licence.trim(), address: address.trim(), emirate, plan, contactEmail: data.contactEmail.trim(), phone: data.phone.trim(), legalType: data.legalType, legalId: data.legalId.trim(), authority: data.authority.trim(), trn: data.vat ? trn : '', tin,
    participant: participantId(tin), status: 'In Onboarding', stage: createOnly ? steps.at(-1) : 'Complete', overdue: false,
    invoices: current?.invoices ?? 0, joined: current?.joined ?? new Date().toISOString().slice(0, 10), structure,
    adminName: adminName.trim(), adminEmail: email.trim(), agreementSignedAt: current?.agreementSignedAt ?? new Date().toISOString(), users: current?.users ?? [], invoiceRecords: current?.invoiceRecords ?? [], certificates: current?.certificates ?? [],
    organization: current?.organization,
    onboardingDetails: current?.onboardingDetails,
    entitlements: current?.entitlements ?? { 'invoices:send': true, 'invoices:receive': true },
    smp: { status: 'Published (demo)', registeredAt: new Date().toISOString() }, audit: [...(current?.audit ?? [])],
  }
  if (createOnly) {
    tenant.smp = { status: 'Not published', registeredAt: null }
    tenant.agreementSignedAt = null
    tenant.onboardingDetails = readOnboardingDetails(data.details)
    const { tradeName = '', licenceExpiry = '', currency = '', logo = '', contacts } = data.profile ?? {}
    saveOrganization(tenant, { ...organizationProfile(tenant), tradeName, licenceExpiry, currency, logo, contacts })
    addEvent(tenant, 'Tenant created', null, { status: tenant.status, name: tenant.name, participant: tenant.participant, companyType: parent ? 'Subsidiary Company' : 'Parent Company' })
  } else {
    issueInvite(tenant)
    addEvent(tenant, 'SMP publication (demo)', current?.smp ?? null, tenant.smp)
    await inviteTenantAdministrator(tenant, email.trim())
    audit(tenant, 'Active', data.reason.trim())
  }
  registerWorkspace(tenant)
  if (current) tenants[tenants.indexOf(current)] = tenant
  else tenants.unshift(tenant)
  if (parent) {
    if (data.groupLink.type === 'Subsidiary') linkSubsidiary(tenant, parent)
    else parent.structure.push({ id: globalThis.crypto.randomUUID(), type: data.groupLink.type, tenantId: tenant.id })
  }
  return tenant
}

let companyChangeQueue = Promise.resolve()

function queueOnboarding(data, current, createOnly = false) {
  return queueCompanyChange(() => saveOnboarding(data, current, createOnly))
}

function queueCompanyChange(change) {
  const result = companyChangeQueue.then(change)
  companyChangeQueue = result.catch(() => {})
  return result
}

function linkSubsidiary(child, parent, reason) {
  const links = companyLinks()
  const current = links.parentByChild.get(child.id)
  if (!parent || !eligibleParent(parent, links) || child.status === 'Archived' || child === parent || containsCompany(child, parent.id) || links.subsidiaryCounts.has(child.id)) {
    throw new Error('Choose an eligible parent company for this subsidiary.')
  }
  if (current && (current.parent === parent || !reason)) {
    throw new Error('This company already has a group relationship. Use Change parent from the subsidiary’s detail page.')
  }
  const previous = current ? { id: current.parent.id, name: current.parent.name } : null
  const next = { id: parent.id, name: parent.name }
  if (current) {
    current.parent.structure.splice(current.parent.structure.indexOf(current.link), 1)
    addEvent(current.parent, 'Subsidiary moved to another parent', { id: child.id, name: child.name }, null, reason)
  }
  parent.structure.push({ id: current?.link.id ?? globalThis.crypto.randomUUID(), type: 'Subsidiary', tenantId: child.id })
  addEvent(child, current ? 'Parent company changed' : 'Subsidiary linked', previous, next, reason)
  addEvent(parent, 'Subsidiary linked', null, { id: child.id, name: child.name }, reason)
}

function structureResponse(tenant) {
  const facts = companyFacts(tenant)
  return { ...companyTree(tenant, tenants, new Set(), facts.companyType), ...facts }
}

function requireProfileChange(tenant) {
  if (!tenants.includes(tenant) || tenant.status === 'Archived') throw new Error('This tenant profile is read-only.')
}

function taxIdentifiers(tenant) {
  return { tin: tenant.tin, trn: tenant.trn, participant: tenant.participant }
}

function requestTaxChange(tenant, data) {
  requireProfileChange(tenant)
  if (tenant.status === 'In Onboarding') throw new Error('Update tax identifiers in onboarding.')
  if (tenant.taxChange) throw new Error('This tenant already has a pending tax change.')
  if (typeof data.reason !== 'string' || !data.reason.trim()) throw new Error('Enter a reason for the tax change.')
  const error = taxError(data, tenant)
  if (error) throw new Error(error)
  const identifiers = { tin: data.tin, trn: data.vat ? data.trn : '', participant: participantId(data.tin) }
  if (identifiers.tin === tenant.tin && identifiers.trn === tenant.trn) throw new Error('Enter a different TIN or TRN.')
  tenant.taxChange = { id: globalThis.crypto.randomUUID(), identifiers, reason: data.reason.trim() }
  addEvent(tenant, 'Tax change requested', taxIdentifiers(tenant), identifiers, tenant.taxChange.reason)
}

function approveTaxChange(tenant, { requestId, decision, reason }) {
  requireProfileChange(tenant)
  const pending = tenant.taxChange
  if (!pending || pending.id !== requestId) throw new Error('This tax request is no longer pending.')
  if (!['approve', 'reject'].includes(decision) || typeof reason !== 'string' || !reason.trim()) throw new Error('Choose a decision and enter a platform review reason.')
  const before = taxIdentifiers(tenant)
  if (decision === 'approve') {
    const after = pending.identifiers
    const error = taxError({ ...after, vat: Boolean(after.trn) }, tenant)
    if (error) throw new Error(error)
    for (const company of tenants) {
      for (const unit of company.structure) {
        if (!unit.tenantId && unit.tin === before.tin) {
          unit.tenantId = tenant.id
          delete unit.tin
        }
      }
    }
    if (before.participant !== after.participant) {
      const registration = tenant.smp
      tenant.smp = { status: 'Requires review after Participant ID change', registeredAt: null }
      addEvent(tenant, 'SMP review required', registration, tenant.smp)
    }
    Object.assign(tenant, after)
    addEvent(tenant, 'Tax change approved', before, after, reason.trim())
  } else addEvent(tenant, 'Tax change rejected', pending.identifiers, before, reason.trim())
  tenant.taxChange = null
}

function updateStatus(tenant, { status, reason }) {
  const transitions = {
    'In Onboarding': ['Archived'], Active: ['Suspended', 'Archived'], Suspended: ['Active', 'Archived'], Archived: [],
  }
  if (!tenants.includes(tenant) || !statuses.includes(status) || !transitions[tenant.status].includes(status) || typeof reason !== 'string' || !reason.trim()) {
    throw new Error('Choose a valid status and provide a reason.')
  }
  audit(tenant, status, reason.trim())
  return tenant
}

async function handle(request, response, next) {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost')
  if (pathname !== '/api/tenants' && !pathname.startsWith('/api/tenants/')) return next()
  return auditRequest(request, response, 'tenants', request.method === 'POST' ? 'tenant-mutation' : 'tenant-read', async () => {

    try {
      const token = request.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
      let actor = authenticate(token, { touch: false })
      if (!actor) return send(response, 401, { error: 'Your session ended. Sign in again.', serverInstance })
      const directory = pathname === '/api/tenants'
      const parts = directory ? [] : pathname.slice('/api/tenants/'.length).split('/')
      if (parts.length > 2 || parts.some((part) => !part)) return send(response, 404, { error: 'Tenant operation not found.' })
      const checks = ['check-company', 'check-tax', 'check-structure', 'create']
      const [id, action] = parts.length === 1 && checks.includes(parts[0]) ? [null, parts[0]] : parts
      const method = request.method
      const body = method === 'POST' ? await readBody(request, ['organization', 'create'].includes(action) ? 100000 : 32000) : null
      actor = authenticate(token)
      if (!actor) return send(response, 401, { error: 'Your session ended. Sign in again.', serverInstance })
      bindAuditActor(actor)
      bindAuditTenant(id)
      authorizeTenantApi(actor, id, action ?? (directory && method === 'GET' ? 'directory' : 'detail'), method, body)
      if (method === 'POST' && (!action || ['create', 'status', 'request-tax-change', 'review-tax-change', 'resend-invite'].includes(action))) requireRecentMfa(token, actor)
      if (directory) {
        if (method === 'GET') return send(response, 200, listTenants(searchParams))
        if (method === 'POST') return send(response, 201, await queueOnboarding(body))
      }
      if (!id && action === 'create' && method === 'POST') return send(response, 201, await queueOnboarding(body, null, true))
      const tenant = tenants.find((item) => item.id === id)
      if (id && !tenant) return send(response, 404, { error: 'Tenant not found.' })
      if (request.method === 'POST' && action === 'check-company') {
        const error = validateCompany(body)
        return send(response, error ? 400 : 200, error ? { error } : { valid: true })
      }
      if (request.method === 'POST' && action === 'check-tax') {
        const data = body
        const error = taxError(data, tenant) || validateRegistration(data)
        return send(response, error ? 400 : 200, error ? { error } : { valid: true })
      }
      if (request.method === 'POST' && action === 'check-structure') {
        const data = body
        getGroupParent(data.groupLink)
        resolveStructure(data.structure)
        return send(response, 200, { valid: true })
      }
      if (tenant && !action && request.method === 'GET') return send(response, 200, tenantDetail(tenant, actor))
      if (tenant && action === 'organization' && request.method === 'POST') {
        const data = body
        requireProfileChange(tenant)
        saveOrganization(tenant, data)
        return send(response, 200, tenantDetail(tenant, actor))
      }
      if (tenant && action === 'request-tax-change' && request.method === 'POST') {
        requestTaxChange(tenant, body)
        return send(response, 200, tenantDetail(tenant, actor))
      }
      if (tenant && action === 'review-tax-change' && request.method === 'POST') {
        approveTaxChange(tenant, body)
        return send(response, 200, tenantDetail(tenant, actor))
      }
      if (tenant && action === 'resend-invite' && request.method === 'POST') {
        issueInvite(tenant, true)
        return send(response, 200, tenantDetail(tenant, actor))
      }
      if (tenant && action === 'invoices' && request.method === 'GET') {
        const direction = searchParams.get('direction') === 'AP' ? 'AP' : 'AR'
        const unitId = searchParams.get('unitId')
        if (!canReadInvoiceHistory(actor, id, direction, unitId)) return send(response, 403, { error: 'Forbidden. You do not have permission to view these invoices.' })
        const records = tenant.invoiceRecords.filter((invoice) => invoice.direction === direction && (!unitId || invoice.unitId === unitId))
        return send(response, 200, { records })
      }
      if (tenant && action === 'validate-invoice' && request.method === 'POST') {
        const data = body
        requireInvoiceEligibility(tenants.find((item) => item.id === id), data)
        return send(response, 200, { valid: true })
      }
      if (tenant && !action && request.method === 'POST') return send(response, 200, await queueOnboarding(body, tenant))
      if (tenant && action === 'structure') {
        if (request.method === 'GET') return send(response, 200, structureResponse(tenant))
        if (request.method === 'POST') {
          const data = body
          if (!tenants.includes(tenant)) throw new Error('The company was updated. Reload and try again.')
          if (data.newParentId || data.subsidiaryTin) {
            requireRecentMfa(token, actor)
            await queueCompanyChange(() => {
              if (!tenants.includes(tenant)) throw new Error('The company was updated. Reload and try again.')
              if (data.newParentId) {
                if (!companyLinks().parentByChild.has(tenant.id) || typeof data.reason !== 'string' || !data.reason.trim() || data.reason.length > 500) {
                  throw new Error('A linked subsidiary and a reason of up to 500 characters are required.')
                }
                linkSubsidiary(tenant, tenants.find(({ id }) => id === data.newParentId), data.reason.trim())
              } else {
                const child = tenants.find(({ tin }) => tin === data.subsidiaryTin)
                if (!child) throw new Error('No tenant matches this subsidiary TIN.')
                linkSubsidiary(child, tenant)
              }
            })
          } else if (data.deactivateId) {
            const before = tenant.structure.find(({ id }) => id === data.deactivateId)?.status ?? 'Active'
            const location = deactivateLocation(tenant, data.deactivateId)
            if (before !== location.status) addEvent(tenant, 'Business location deactivated', { name: location.name, status: before }, location)
          } else {
            const unit = addUnit(tenant, data)
            if (unit.type === 'Location') addEvent(tenant, 'Business location added', null, unit)
          }
          return send(response, 200, structureResponse(tenant))
        }
      }
      if (tenant && action === 'status' && request.method === 'POST') {
        return send(response, 200, tenantDetail(updateStatus(tenant, body), actor))
      }
      return send(response, 404, { error: 'Tenant or operation not found.' })
    } catch (error) {
      return send(response, error.status ?? 400, { error: error.message, code: error.code })
    }
  })
}

export default function tenantApi() {
  return {
    name: 'tenant-demo-api',
    configureServer(server) { server.middlewares.use(handle) },
    configurePreviewServer(server) { server.middlewares.use(handle) },
  }
}

















