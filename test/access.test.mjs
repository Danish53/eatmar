import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import tenantApi from '../server/tenantApi.mjs'
import userApi from '../server/userApi.mjs'
import { permissionsFor, rolesFor } from '../server/roles.mjs'
import { sessionIdle } from '../server/sessionPolicy.mjs'
import { acceptInvitation, authenticate, authorizeTenantApi, beginInvitation, changeUser, inviteUser, localInviteOutbox, previewSession, refreshMfa, registerWorkspace, requireRecentMfa, signInUser } from '../server/userStore.mjs'

const preview = { id: 'preview-admin', tenantId: null, role: 'Super Admin' }
const actor = (role, tenantId = null, assignments = []) => ({ role, tenantId, assignments })

test('the five platform roles preserve critical role boundaries', () => {
  assert.deepEqual(rolesFor(null).map(({ name }) => name), ['Super Admin', 'Operations', 'Support', 'Finance', 'Auditor (Read-Only)'])
  const checks = [
    ['Super Admin', 'platform:configure', true],
    ['Operations', 'peppol:monitor', true],
    ['Operations', 'billing:adjust', false],
    ['Operations', 'tax:approve', false],
    ['Support', 'support:read_access', true],
    ['Support', 'tenants:approve', false],
    ['Finance', 'billing:adjust', true],
    ['Finance', 'invoices:view-sent', false],
    ['Auditor (Read-Only)', 'audit:export', true],
    ['Auditor (Read-Only)', 'invoices:retry', false],
  ]
  for (const [role, permission, allowed] of checks) assert.equal(permissionsFor(actor(role), null).has(permission), allowed)
  assert.equal(permissionsFor(actor('Support', null, [{ roleId: 'Operations' }]), null).has('tenants:update'), false)
  assert.equal(permissionsFor(actor('Support', null, [{ roleId: 'Operations' }]), null).has('tenants:details'), false)
})

test('invoice validation requires both scoped permission and tenant entitlement', () => {
  for (const [id, enabled] of [['scope-enabled', true], ['scope-disabled', false]]) {
    registerWorkspace({ id, structure: [{ id: 'unit-a', type: 'Sub-tenant' }, { id: 'unit-b', type: 'Sub-tenant' }], entitlements: { 'invoices:send': enabled } })
  }
  const sender = { ...actor('Viewer', 'scope-enabled', [{ roleId: 'Invoice Approver', unitId: 'unit-a' }]) }
  const request = { direction: 'AR', unitId: 'unit-a' }
  assert.doesNotThrow(() => authorizeTenantApi(sender, 'scope-enabled', 'validate-invoice', 'POST', request))
  for (const [user, scope, data] of [
    [sender, 'scope-enabled', { ...request, unitId: 'unit-b' }],
    [sender, 'scope-disabled', request],
    [preview, 'scope-disabled', request],
    [actor('Viewer', 'scope-enabled'), 'scope-enabled', request],
  ]) assert.throws(() => authorizeTenantApi(user, scope, 'validate-invoice', 'POST', data), { status: 403 })
})

test('protects the last Super Admin and blocks self-suspension', () => {
  const session = previewSession()
  const admin = authenticate(session.token)
  assert.throws(() => changeUser(admin, null, admin.id, { action: 'suspend' }), /own account/)
  assert.throws(() => changeUser(admin, null, admin.id, { action: 'expiry', expiry: '2099-01-01' }), /active Super Admin/)
})

function authenticatorCode(key) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...key].map((char) => alphabet.indexOf(char).toString(2).padStart(5, '0')).join('')
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const mac = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)))).update(counter).digest()
  return ((mac.readUInt32BE(mac.at(-1) & 15) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0')
}

async function enroll(admin, role, suffix) {
  const email = suffix + '@example.test'
  await inviteUser(admin, null, { name: 'Security Tester', userId: suffix, email, role })
  const token = localInviteOutbox.at(-1).path.split('/').at(-1)
  const { key } = beginInvitation(token)
  const password = 'A password chosen by its owner'
  await assert.rejects(acceptInvitation({ token, password }), /authenticator code/)
  const session = await acceptInvitation({ token, password, code: authenticatorCode(key) })
  assert.throws(() => beginInvitation(token), /expired|unavailable/)
  return { ...session, password, email, key }
}

test('privileged operations require a fresh MFA check', async () => {
  const admin = authenticate(previewSession().token)
  const managed = await enroll(admin, 'Operations', 'security-step-up')
  const actor = authenticate(managed.token)
  const original = Date.now
  const start = Date.now()
  try {
    Date.now = () => start + 5 * 60_000 + 2000
    assert.throws(() => requireRecentMfa(managed.token, actor), { status: 403, code: 'STEP_UP_REQUIRED' })
    await assert.rejects(refreshMfa(managed.token, actor, { password: 'incorrect', code: authenticatorCode(managed.key) }), { status: 403 })
    await refreshMfa(managed.token, actor, { password: managed.password, code: authenticatorCode(managed.key) })
    assert.doesNotThrow(() => requireRecentMfa(managed.token, actor))
  } finally { Date.now = original }
})

test('MFA cannot be bypassed and inactive sessions are rejected without polling extending them', async () => {
  const admin = authenticate(previewSession().token)
  const session = await enroll(admin, 'Operations', 'security-ops')
  await assert.rejects(signInUser({ email: session.email, password: session.password }), /Sign-in failed/)
  const original = Date.now
  const start = Date.now()
  try {
    Date.now = () => start + sessionIdle / 2
    assert(authenticate(session.token, { touch: false }))
    Date.now = () => start + sessionIdle + 100
    assert.equal(authenticate(session.token), null)
  } finally { Date.now = original }

  const revoked = await enroll(admin, 'Operations', 'security-revoked')
  changeUser(admin, null, revoked.account.id, { action: 'force-logout' })
  assert.equal(authenticate(revoked.token), null)
})

function middlewareServer() {
  const handlers = []
  const vite = { middlewares: { use(fn) { handlers.push(fn) } } }
  tenantApi().configureServer(vite)
  userApi().configureServer(vite)
  return createServer((request, response) => {
    let index = 0
    function next() {
      if (handlers[index]) return handlers[index++](request, response, next)
      response.writeHead(404).end()
    }
    next()
  })
}

test('protected HTTP operations reject insufficient grants and audit events are read-only', async () => {
  const server = middlewareServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  const prefix = '/api/user-management/'
  const raw = (path, token, method = 'GET', data) => fetch(url + path, {
    method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' },
    ...(data ? { body: JSON.stringify(data) } : {}),
  })
  try {
    const root = await (await raw(prefix + 'preview-session', null, 'POST')).json()
    const admin = authenticate(root.token)
    const finance = await enroll(admin, 'Finance', 'security-finance')
    assert.equal((await raw('/api/tenants')).status, 401)
    assert.equal((await raw('/api/tenants', finance.token)).status, 200)
    assert.equal((await raw('/api/tenants/tenant-1/status', finance.token, 'POST', { status: 'Suspended', reason: 'Denied' })).status, 403)
    assert.equal((await raw('/api/tenants/tenant-1/invoices?direction=AR', finance.token)).status, 403)
    assert.equal((await raw(prefix + 'roles', finance.token, 'POST', { name: 'Unauthorized', permissions: ['roles:create'] })).status, 403)
    const downgrade = await raw(prefix + 'roles/Finance', root.token, 'POST', { action: 'replace', userId: admin.id })
    assert.equal(downgrade.status, 400)
    assert.match((await downgrade.json()).error, /active Super Admin/)
    assert.equal((await raw(prefix + 'audit', root.token, 'DELETE')).status, 404)
    assert.equal((await raw(prefix + 'security-events', finance.token)).status, 403)
    const onboarding = {
      name: 'Harbor Logistics LLC', licence: 'LIC-2030', address: 'Marina Road, Dubai', emirate: 'Dubai',
      contact: 'Nadia Saleh', contactEmail: 'office@example.org', phone: '+971 555 010 200', plan: 'Free',
      legalType: 'TL', legalId: 'LIC-2030', authority: 'Dubai licensing authority',
      vat: false, tin: '9012345678', participantConfirmed: true, structure: [],
      adminName: 'Imran Ali', email: 'tenant-admin@example.org',
      details: { city: 'Dubai', vatScheme: 'VAT', freeZone: 'No' },
      profile: { currency: 'AED', tradeName: 'Harbor Logistics' },
    }
    const create = '/api/tenants/create'
    assert.equal((await raw(create, finance.token, 'POST', onboarding)).status, 403)
    const result = await raw(create, root.token, 'POST', onboarding)
    assert.equal(result.status, 201)
    const tenant = await result.json()
    assert.equal(tenant.status, 'In Onboarding')
    assert.equal(tenant.smp.status, 'Not published')
    assert.equal(tenant.adminInvite, undefined)
    assert.equal((await raw(create, root.token, 'POST', onboarding)).status, 400)
    const path = '/api/tenants/' + tenant.id
    const directory = await (await raw('/api/tenants?q=' + tenant.id, root.token)).json()
    assert.equal(directory.rows[0].stage, 'Review & activate')
    assert.equal(directory.rows[0].id, tenant.id)
    assert.equal((await raw(path + '/status', root.token, 'POST', { status: 'Active', reason: 'Bypass approval' })).status, 400)
    const detail = await (await raw(path, root.token)).json()
    assert.equal(detail.profile.tradeName, 'Harbor Logistics')
    assert.equal(detail.onboardingDetails.city, 'Dubai')
    const { locations, ...profile } = detail.profile
    const edited = await (await raw(path + '/organization', root.token, 'POST', { ...profile, tradeName: 'Harbor Logistics UAE' })).json()
    assert.equal(edited.profile.tradeName, 'Harbor Logistics UAE')
    const archived = await (await raw(path + '/status', root.token, 'POST', { status: 'Archived', reason: 'Company withdrew' })).json()
    assert.equal(archived.status, 'Archived')
    assert(archived.audit.some(({ action, reason }) => action === 'Status changed' && reason === 'Company withdrew'))
    assert(archived.audit.some(({ action }) => action === 'Tenant created'))
    const parentResponse = await raw(create, root.token, 'POST', { ...onboarding, name: 'Harbor Holdings LLC', tin: '9012345679' })
    assert.equal(parentResponse.status, 201)
    const parent = await parentResponse.json()
    const childResponse = await raw(create, root.token, 'POST', {
      ...onboarding, name: 'Harbor Trading LLC', tin: '9012345680',
      groupLink: { type: 'Subsidiary', parentId: parent.id },
    })
    assert.equal(childResponse.status, 201)
    const child = await childResponse.json()
    const childPath = '/api/tenants/' + child.id
    const parentPath = '/api/tenants/' + parent.id
    assert.notEqual(child.participant, parent.participant)
    const grouped = await (await raw(parentPath + '/structure', root.token)).json()
    assert.equal(grouped.companyType, 'Parent Company')
    assert.equal(grouped.children.find(({ type }) => type === 'Subsidiary').tenantId, child.id)
    const childStructure = await (await raw(childPath + '/structure', root.token)).json()
    assert.equal(childStructure.parentCompany.id, parent.id)
    const eligible = await (await raw('/api/tenants?eligibleParent=1&q=' + child.id, root.token)).json()
    assert.equal(eligible.total, 0)
    const filtered = await (await raw('/api/tenants?companyView=subsidiary&parentId=' + parent.id, root.token)).json()
    assert.equal(filtered.rows[0].id, child.id)
    assert.equal((await raw(parentPath + '/structure', root.token, 'POST', { newParentId: child.id, reason: 'Invalid' })).status, 400)
    assert.equal((await raw(childPath + '/structure', root.token, 'POST', { newParentId: child.id, reason: 'Invalid' })).status, 400)
    assert.equal((await raw(childPath + '/structure', finance.token, 'POST', { newParentId: 'tenant-1', reason: 'Unauthorized' })).status, 403)
    assert.equal((await raw(childPath + '/structure', root.token, 'POST', { newParentId: 'tenant-1' })).status, 400)
    const moved = await (await raw(childPath + '/structure', root.token, 'POST', { newParentId: 'tenant-1', reason: 'Group reorganization' })).json()
    assert.equal(moved.parentCompany.id, 'tenant-1')
    const updatedParent = await (await raw(parentPath + '/structure', root.token)).json()
    assert(!updatedParent.children.some(({ tenantId }) => tenantId === child.id))
    const movedDetail = await (await raw(childPath, root.token)).json()
    assert(movedDetail.audit.some(({ action, reason }) => action === 'Parent company changed' && reason === 'Group reorganization'))
    const withLocation = await (await raw(childPath + '/structure', root.token, 'POST', { type: 'Location', name: 'Dubai office' })).json()
    const location = withLocation.children.find(({ type }) => type === 'Location')
    assert.equal(location.participant, null)
    const withInactiveLocation = await (await raw(childPath + '/structure', root.token, 'POST', { deactivateId: location.id })).json()
    assert.equal(withInactiveLocation.children.find(({ id }) => id === location.id).status, 'Inactive')
    const inviteAddress = 'resend-check@example.test'
    const invitation = await (await raw(prefix + 'users', root.token, 'POST', {
      name: 'Resend Check', userId: 'STAFF-RESEND-CHECK', email: inviteAddress, role: 'Finance',
    })).json()
    const originalToken = localInviteOutbox.findLast(({ to }) => to === inviteAddress).path.split('/').at(-1)
    const resendPath = prefix + 'users/' + invitation.id
    assert.equal((await raw(resendPath, finance.token, 'POST', { action: 'resend-invitation' })).status, 403)
    assert.equal((await raw(resendPath, root.token, 'POST', { action: 'resend-invitation' })).status, 200)
    const replacementToken = localInviteOutbox.findLast(({ to }) => to === inviteAddress).path.split('/').at(-1)
    assert.notEqual(replacementToken, originalToken)
    assert.throws(() => beginInvitation(originalToken), /unavailable/)
    assert.doesNotThrow(() => beginInvitation(replacementToken))
    const managed = await enroll(admin, 'Super Admin', 'directory-admin')
    const directoryUsers = await (await raw(prefix + 'directory?q=Al%20Noor', managed.token)).json()
    assert(directoryUsers.rows.some((row) => row.tenantId === 'tenant-1'))
    assert(!directoryUsers.rows.some((row) => row.tenantId === 'tenant-5'))
    assert.equal((await raw(prefix + 'directory', finance.token)).status, 403)
    const tenantScope = '?tenant=tenant-1&admin=1'
    const tenantInvite = { name: 'Tenant Invitee', userId: 'DIRECTORY-TA', email: 'directory-tenant-admin@example.test', role: 'Tenant Admin', reason: 'Provision tenant staff' }
    assert.equal((await raw(prefix + 'users' + tenantScope, root.token, 'POST', tenantInvite)).status, 403)
    assert.equal((await raw(prefix + 'users' + tenantScope, managed.token, 'POST', { ...tenantInvite, reason: '' })).status, 400)
    const tenantInviteResponse = await raw(prefix + 'users' + tenantScope, managed.token, 'POST', tenantInvite)
    assert.equal(tenantInviteResponse.status, 201)
    const tenantAdmin = await tenantInviteResponse.json()
    const tenantToken = localInviteOutbox.findLast(({ to }) => to === tenantInvite.email).path.split('/').at(-1)
    const setup = beginInvitation(tenantToken)
    const activationPassword = 'Chosen by the tenant invitee'
    const tenantSession = await acceptInvitation({ token: tenantToken, password: activationPassword, code: authenticatorCode(setup.key) })
    assert.equal((await raw(prefix + 'users?tenant=tenant-5&admin=1', tenantSession.token)).status, 403)
    assert.equal((await raw(prefix + 'users', tenantSession.token)).status, 403)
    const viewerResponse = await raw(prefix + 'users' + tenantScope, managed.token, 'POST', { ...tenantInvite, userId: 'DIRECTORY-TV', email: 'directory-viewer@example.test', role: 'Viewer' })
    assert.equal(viewerResponse.status, 201)
    const viewer = await viewerResponse.json()
    const viewerToken = localInviteOutbox.at(-1).path.split('/').at(-1)
    const viewerPath = prefix + 'users/' + viewer.id + tenantScope
    assert.equal((await raw(viewerPath, managed.token, 'POST', { action: 'revoke-invitation', reason: 'Invitation withdrawn' })).status, 200)
    assert.throws(() => beginInvitation(viewerToken), /unavailable/)
    const tenantUserPath = prefix + 'users/' + tenantAdmin.id + tenantScope
    assert.equal((await raw(tenantUserPath, managed.token, 'POST', { action: 'profile', name: 'Updated Tenant Admin', phone: '+971 555 010 200', reason: 'Update contact information' })).status, 200)
    assert.equal((await raw(prefix + 'roles/Viewer' + tenantScope, managed.token, 'POST', { action: 'replace', userId: tenantAdmin.id, reason: 'Role reassignment' })).status, 200)
    assert.equal((await raw(tenantUserPath, managed.token, 'POST', { action: 'suspend', reason: 'Access under review' })).status, 200)
    assert.equal(authenticate(tenantSession.token), null)
    await assert.rejects(signInUser({ email: tenantInvite.email, password: activationPassword, code: authenticatorCode(setup.key) }), /Sign-in failed/)
    const userAudit = await (await raw(prefix + 'audit' + tenantScope + '&user=' + tenantAdmin.id, managed.token)).json()
    assert(userAudit.some(({ action, reason }) => action === 'User suspended' && reason === 'Access under review'))
    const events = await (await raw(prefix + 'security-events?outcome=Failure', root.token)).json()
    assert(events.rows.some((event) => event.actorId === finance.account.id && event.status === 403 && event.requestId))
    assert(!JSON.stringify(events).includes(finance.token))
  } finally { await new Promise((resolve) => server.close(resolve)) }
})

