import { auditContext } from './securityAudit.mjs'
import { sessionIdle, sessionLifetime } from './sessionPolicy.mjs'
import { assertAssignable, catalog, forbidden, getRole, grants, permissionsFor, requirePermission, rolesFor, saveRole, userManagementActor } from './roles.mjs'
import { randomUUID } from 'node:crypto'
import { demoApprover } from '../src/features/tenants/model.js'
import { digest, hashPassword, mfaSecret, mfaSetupKey, openMfa, secretToken, verifyMfa, verifyPassword } from './userIdentity.mjs'

const day = 86_400_000
const accounts = new Map()
const workspaces = new Map()
const invitations = new Map()
const sessions = new Map()
const history = []
export const localInviteOutbox = []

const previewAdmin = { id: 'preview-admin', userId: 'PLT-001', name: demoApprover, email: 'admin@atmar.example', role: 'Super Admin', previewOnly: true, tenantId: null, tenantName: 'Platform', locations: [], state: 'Active', expiry: '', lastLogin: null, mfa: null }
accounts.set(previewAdmin.id, previewAdmin)
accounts.set('preview-auditor', { id: 'preview-auditor', userId: 'PLT-002', name: 'Omar Farooq', email: 'omar@atmar.example', role: 'Read-only Auditor', tenantId: null, tenantName: 'Platform', locations: [], state: 'Active', expiry: new Date(Date.now() + 7 * day).toISOString().slice(0, 10), lastLogin: null, mfa: null })

export function registerWorkspace(tenant) {
  workspaces.set(tenant.id, tenant)
}

export function seedWorkspaceUsers(tenant) {
  registerWorkspace(tenant)
  for (const user of tenant.users) {
    accounts.set(user.id, {
      id: user.id, userId: user.id.toUpperCase(), name: tenant.contact, email: user.email,
      role: 'Tenant Admin', tenantId: tenant.id, locations: [], state: 'Active', expiry: user.expires ?? '',
      lastLogin: null, mfaFixture: user.mfa === 'Enabled',
    })
  }
}

function expiresAt(date) {
  return date ? Date.parse(date + 'T00:00:00+04:00') : Infinity
}

function status(account) {
  return account.state !== 'Deactivated' && expiresAt(account.expiry) <= Date.now() ? 'Expired' : account.state
}

function publicAccount(account) {
  const { id, userId, name, email, role, tenantId, tenantName, unitId, locations, expiry, lastLogin, createdAt, invitationAcceptedAt, inviteExpires, invitationRevokedAt, invitedBy, phone, avatar } = account
  const workspace = workspaces.get(tenantId)
  const unit = workspace?.structure.find((item) => unitId && item.id === unitId)
  return { id, userId, name, email, phone, avatar, createdAt, invitedBy, inviteExpires, emailVerified: Boolean(invitationAcceptedAt), userType: tenantId ? ((account.roleId ?? role) === 'Tenant Admin' ? 'Tenant Admin' : 'Tenant User') : ((account.roleId ?? role) === 'Super Admin' ? 'Platform Super Admin' : 'Platform Staff'), role: getRole(tenantId, account.roleId ?? role)?.name ?? role, tenantId, organizationName: workspace?.name, tenantName: unit?.name ?? workspace?.name ?? tenantName, locations, expiry, lastLogin, invitedAt: createdAt, invitationStatus: invitationRevokedAt ? 'Revoked' : invitationAcceptedAt ? 'Accepted' : account.state === 'Invited' ? (inviteExpires <= Date.now() ? 'Expired' : 'Pending') : undefined, status: status(account), mfa: account.mfa || account.mfaFixture ? 'On' : 'Off' }
}

function audit(actor, action, account, before, after, reason) {
  history.unshift(Object.freeze({ id: randomUUID(), actor: actor.name, actorId: actor.id, actorRole: actor.role, requestId: auditContext().requestId, action, user: account.name, resourceId: account.id, tenantId: account.tenantId, reason, at: new Date().toISOString(), before: auditSnapshot(before), after: auditSnapshot(after) }))
}

function auditSnapshot(value) {
  if (!value || !Object.hasOwn(value, 'avatar')) return structuredClone(value)
  const { avatar, ...fields } = value
  return { ...structuredClone(fields), profileImage: Boolean(avatar) }
}

function profileImage(value) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string' || value.length > 87500 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error('Choose a PNG or JPEG image up to 64 KB.')
  }
  const bytes = Buffer.from(value.split(',')[1], 'base64')
  const signature = value.startsWith('data:image/png') ? '89504e470d0a1a0a' : 'ffd8ff'
  if (bytes.length > 65536 || !bytes.toString('hex').startsWith(signature)) throw new Error('Choose a valid PNG or JPEG image.')
  return value
}

function requireString(value, label, length = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > length) throw new Error('Enter a valid ' + label + '.')
  return value.trim()
}

function optionalPhone(value) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string' || !/^\+?[\d ()-]{7,24}$/.test(value.trim())) throw new Error('Enter a valid phone number.')
  return value.trim()
}

function expiryValue(value) {
  if (value === '' || value == null) return ''
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error('Enter a valid expiry date.')
  return value
}

function workspaceLocations(tenantId) {
  return workspaces.get(tenantId)?.structure.filter(({ type, status }) => type === 'Location' && status !== 'Inactive').map(({ id, name }) => ({ id, name })) ?? []
}

function workspaceUnits(tenantId) {
  return workspaces.get(tenantId)?.structure
    .filter(({ type, tenantId: linkedTenant, tin }) => type === 'Sub-tenant' && !linkedTenant && !tin)
    .map(({ id, name }) => ({ id, name })) ?? []
}

function cleanLocations(tenantId, locations) {
  const allowed = new Set(workspaceLocations(tenantId).map(({ id }) => id))
  if (!Array.isArray(locations) || locations.some((id) => !allowed.has(id))) throw new Error('Select locations in this workspace.')
  return [...new Set(locations)]
}

function issueSession(account, device) {
  const token = secretToken()
  const now = Date.now()
  const label = typeof device === 'string' ? device.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 160) : ''
  for (const [key, session] of sessions) if (!activeSession(session, now)) sessions.delete(key)
  sessions.set(digest(token), {
    id: randomUUID(), accountId: account.id, created: now, lastSeen: now, lastMfaAt: account.mfa ? now : null,
    expires: Math.min(now + sessionLifetime, expiresAt(account.expiry)), device: label,
  })
  account.lastLogin = new Date().toISOString()
  return { token, account: accountSummary(account) }
}

export function previewSession(device) {
  if (status(previewAdmin) !== 'Active') throw new Error('The preview admin account is unavailable.')
  return issueSession(previewAdmin, device)
}

function activeSession(session, now = Date.now()) {
  return session.expires > now && session.lastSeen + sessionIdle > now
}

export function authenticate(token, { touch = true } = {}) {
  const key = token ? digest(token) : ''
  const session = sessions.get(key)
  const account = session && accounts.get(session.accountId)
  if (!account || !activeSession(session) || status(account) !== 'Active' || workspaces.get(account.tenantId)?.status === 'Archived') {
    sessions.delete(key)
    return null
  }
  if (touch) session.lastSeen = Date.now()
  return account
}

const mfaWindow = 5 * 60_000

export function requireRecentMfa(token, actor) {
  if (actor.previewOnly) return
  const session = sessions.get(digest(token))
  if (!actor.mfa || !session?.lastMfaAt || Date.now() - session.lastMfaAt >= mfaWindow) {
    throw Object.assign(new Error('Confirm your password and authenticator code to continue.'), { status: 403, code: 'STEP_UP_REQUIRED' })
  }
}

export async function refreshMfa(token, actor, { password, code }) {
  const session = sessions.get(digest(token))
  if (!actor.mfa || !session) throw forbidden('MFA is unavailable for this session.')
  const now = Date.now()
  const attempts = session.stepUpAttempts?.until > now ? session.stepUpAttempts : { until: now + 60_000, count: 0 }
  session.stepUpAttempts = attempts
  if (++attempts.count > 8) throw Object.assign(new Error('Too many authentication attempts. Try again shortly.'), { status: 429 })
  const verified = await verifyPassword(password, actor.credentials)
  const window = verified ? verifyMfa(openMfa(actor.mfa), code, actor.lastMfaWindow) : null
  if (window === null || authenticate(token, { touch: false }) !== actor) throw forbidden('Authentication failed.')
  actor.lastMfaWindow = window
  session.lastMfaAt = Date.now()
  delete session.stepUpAttempts
  return { verified: true }
}

export function accountSummary(account) {
  return { ...publicAccount(account), permissions: [...permissionsFor(account, account.tenantId)] }
}

export function revokeSession(token) {
  if (token) sessions.delete(digest(token))
}

function revokeAll(account) {
  for (const [key, session] of sessions) if (session.accountId === account.id) sessions.delete(key)
}

const userActions = {
  'terminate-session': 'security:terminate_sessions', profile: 'users:update', expiry: 'users:update', suspend: 'users:suspend', deactivate: 'users:deactivate',
  reactivate: 'users:reactivate', 'force-logout': 'security:terminate_sessions',
}

function userCapabilities(actor, scope) {
  const permissions = permissionsFor(actor, scope)
  const writable = workspaces.get(scope)?.status !== 'Archived'
  return {
    audit: permissions.has('audit:view'), sessions: permissions.has('security:view'), assign: writable && permissions.has('users:assign_role'),
    invite: writable && permissions.has('users:create') && permissions.has('users:assign_role'),
    actions: writable ? Object.entries(userActions).filter(([, permission]) => permissions.has(permission)).map(([action]) => action) : [],
  }
}

export function userDetails(actor, scope, id, showSessions = false) {
  requirePermission(actor, scope, 'users:view')
  if (showSessions) requirePermission(actor, scope, 'security:view')
  const user = accounts.get(id)
  if (!user || user.tenantId !== scope) throw Object.assign(new Error('User not found in this workspace.'), { status: 404 })
  return {
    user: publicAccount(user), capabilities: userCapabilities(actor, scope), actorId: actor.id,
    roles: rolesFor(scope).map(({ id, name }) => ({ id, name })), workspaceName: workspaces.get(scope)?.name, companyType: scope ? ([...workspaces.values()].some(({ structure }) => structure.some((link) => link.tenantId === scope || (link.tin && link.tin === workspaces.get(scope)?.tin))) ? 'Subsidiary Company' : 'Parent Company') : undefined,
    createdAt: user.createdAt ?? null, catalog: catalog(scope),
    security: showSessions ? { loginHistory: user.loginHistory ?? [], passwordUpdatedAt: user.passwordUpdatedAt } : undefined,
    assignments: grants(user).map(({ roleId, unitId }) => ({ role: getRole(scope, roleId)?.name, description: getRole(scope, roleId)?.description, roleId, unitId, permissions: [...permissionsFor(user, scope, unitId)] })),
    sessions: showSessions ? [...sessions.values()].filter((session) => session.accountId === id && activeSession(session))
      .map(({ id: sessionId, created, lastSeen, expires, device }) => ({ id: sessionId, created, lastSeen, expires, device })) : undefined,
  }
}

function requireWorkspace(scope, write = false) {
  if (scope && !workspaces.has(scope)) throw Object.assign(new Error('Workspace not found.'), { status: 404 })
  if (write && workspaces.get(scope)?.status === 'Archived') throw new Error('This workspace is read-only.')
}

export function listRoleProfiles(actor, scope) {
  requirePermission(actor, scope, 'roles:view')
  requireWorkspace(scope)
  const permissions = permissionsFor(actor, scope)
  const writable = workspaces.get(scope)?.status !== 'Archived'
  const capabilities = {
    create: writable && permissions.has('roles:create') && permissions.has('roles:assign_permissions'),
    edit: writable && permissions.has('roles:update') && permissions.has('roles:assign_permissions'),
    assign: writable && permissions.has('users:assign_role'),
  }
  const users = [...accounts.values()].filter((user) => user.tenantId === scope)
  const units = workspaceUnits(scope)
  return {
    catalog: catalog(scope), title: workspaces.get(scope)?.name ?? 'Platform', capabilities,
    roles: rolesFor(scope).map((role) => ({
      ...role, assignments: users.flatMap((user) => grants(user).filter(({ roleId }) => roleId === role.id).map((grant) => ({
        userId: user.id, userName: user.name, unitId: grant.unitId,
        unitName: units.find(({ id }) => id === grant.unitId)?.name, primary: Boolean(grant.primary),
      }))),
    })),
    users: capabilities.assign ? users.filter((user) => user.state !== 'Deactivated').map(({ id, name, userId }) => ({ id, name, userId })) : [],
    units,
  }
}

export function manageRole(actor, scope, id, data) {
  requireWorkspace(scope, true)
  if (['assign', 'unassign', 'replace'].includes(data.action)) {
    requirePermission(actor, scope, 'users:assign_role')
    const role = getRole(scope, id)
    const user = accounts.get(data.userId)
    const unitId = data.unitId || null
    if (!role || !user || user.tenantId !== scope || user.state === 'Deactivated') throw new Error('Select a role and user in this workspace.')
    if (role.id === 'Super Admin' && data.action !== 'replace') throw forbidden('Super Admin must be the primary role.')
    if (unitId && !workspaceUnits(scope).some((unit) => unit.id === unitId)) throw new Error('Select a unit in this workspace.')
    assertAssignable(actor, scope, role, unitId)
    const matches = (grant) => grant.roleId === role.id && grant.unitId === unitId
    const before = grants(user)
    if (data.action === 'replace') {
      const oldRole = getRole(scope, before[0].roleId)
      if (oldRole) assertAssignable(actor, scope, oldRole, before[0].unitId)
      if (before[0].roleId === 'Super Admin' && role.id !== 'Super Admin') lastAdminGuard(user, true)
      if (role.id === 'Super Admin' && user.expiry) throw new Error('Remove the expiry date before assigning Super Admin.')
      if (before[0].roleId === 'Super Admin' || role.id === 'Super Admin') {
        if (actor.previewOnly || !actor.mfa) throw forbidden('A managed Super Admin with MFA must change this role.')
      }
      user.roleId = role.id
      user.role = role.name
      user.unitId = unitId
      user.assignments = (user.assignments ?? []).filter((grant) => !matches(grant))
    } else if (data.action === 'assign') {
      if (before.some(matches)) throw new Error('This user already holds the role in that scope.')
      user.assignments = [...(user.assignments ?? []), { roleId: role.id, unitId }]
    } else {
      if (!user.assignments?.some(matches)) throw new Error('Only supplemental role assignments can be removed here.')
      user.assignments = user.assignments.filter((grant) => !matches(grant))
    }
    audit(actor, { assign: 'Role assigned', unassign: 'Role removed', replace: 'Primary role changed' }[data.action] + ': ' + role.name, user, before, grants(user), data.reason)
    return { id: role.id }
  } else {
    const previous = id ? getRole(scope, id) : null
    const role = saveRole(actor, scope, id, data)
    audit(actor, previous ? 'Role permissions updated' : 'Role created', { id: role.id, name: role.name, tenantId: scope }, previous, role, data.reason)
    return { id: role.id }
  }
}

export function canReadInvoiceHistory(actor, tenantId, direction, unitId = null) {
  const scope = actor.tenantId
  const permission = direction === 'AP' ? 'invoices:view-received' : 'invoices:view-sent'
  return (!scope || scope === tenantId) && permissionsFor(actor, scope, unitId).has(permission)
}

const tenantRead = { directory: 'tenants:view', detail: 'tenants:details', structure: 'tenants:details' }
const tenantWrite = {
  create: ['tenants:onboard'], 'check-company': ['tenants:onboard'], 'check-tax': ['tenants:onboard'], 'check-structure': ['tenants:onboard'],
  detail: ['tenants:approve', 'tenants:activate'], organization: ['organization:manage'],
  'request-tax-change': ['tax:request'], 'review-tax-change': ['tax:approve'],
  'resend-invite': ['users:create'], structure: ['tenants:update'],
}
const tenantStatusActions = { Active: 'tenants:reactivate', Suspended: 'tenants:suspend', Archived: 'tenants:archive' }

export function authorizeTenantApi(actor, tenantId, action, method, data = {}) {
  if (action === 'validate-invoice' && method === 'POST') {
    const workspace = workspaces.get(tenantId)
    if (!workspace || actor.tenantId && actor.tenantId !== tenantId) throw forbidden('This invoice belongs to an unavailable tenant.')
    const unitId = data.unitId || null
    if (unitId && !workspaceUnits(tenantId).some((unit) => unit.id === unitId)) throw forbidden('This unit is outside the invoice workspace.')
    const direction = data.direction
    if (!['AR', 'AP'].includes(direction)) throw new Error('Choose an invoice direction.')
    const capability = direction === 'AP' ? 'invoices:receive' : 'invoices:send'
    requirePermission(actor, actor.tenantId, capability, unitId)
    if (workspace.entitlements?.[capability] !== true) throw forbidden('This tenant does not have the required invoice entitlement.')
    return
  }

  if (action === 'invoices' && method === 'GET') return
  const required = method === 'GET' ? [tenantRead[action]]
    : method === 'POST' && action === 'status' ? [tenantStatusActions[data.status]]
    : method === 'POST' ? tenantWrite[action] : null
  if (!required?.length || required.some((permission) => typeof permission !== 'string')) throw forbidden('This operation is unavailable.')
  for (const permission of required) requirePermission(actor, null, permission)
}

export function listUserDirectory(actor, params) {
  requirePermission(actor, null, 'users:view')
  const scopes = [...workspaces.values()].filter(({ id }) => permissionsFor(actor, id).has('users:view'))
  const visible = new Set(scopes.map(({ id }) => id))
  const rows = [...accounts.values()].filter(({ tenantId }) => !tenantId || visible.has(tenantId)).map(publicAccount)
  const query = (params.get('q') ?? '').trim().toLowerCase()
  const filtered = rows.filter((row) =>
    (params.get('view') !== 'invitations' || row.invitationStatus) &&
    (!query || [row.name, row.email, row.userId, row.organizationName, row.tenantName].some((value) => value?.toLowerCase().includes(query))) &&
    (!params.get('org') || params.get('org') === (row.tenantId ?? 'platform')) &&
    (!params.get('type') || params.get('type') === row.userType) &&
    (!params.get('role') || params.get('role') === row.role) &&
    (!params.get('status') || params.get('status') === (params.get('view') === 'invitations' ? row.invitationStatus : row.status)) &&
    (params.get('view') === 'invitations' || !params.get('verified') || (params.get('verified') === 'yes') === row.emailVerified),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page'))) || 1))
  return {
    rows: filtered.slice((page - 1) * 10, page * 10).map((row) => {
      const capabilities = userCapabilities(userManagementActor(actor, row.tenantId), row.tenantId)
      return {
        ...row, canManageInvitation: capabilities.invite,
        canEdit: row.status !== 'Deactivated' && capabilities.actions.includes('profile'),
        canDelete: row.id !== actor.id && row.status !== 'Deactivated' && capabilities.actions.includes('deactivate'),
      }
    }), total: filtered.length, page, pages,
    summary: { total: rows.length, active: rows.filter((row) => row.status === 'Active').length,
      pending: rows.filter((row) => row.invitationStatus === 'Pending').length, suspended: rows.filter((row) => row.status === 'Suspended').length },
    organizations: scopes.map(({ id, name, status }) => ({ id, name, status })),
    roles: [...new Set(rows.map(({ role }) => role))].sort(),
    capabilities: userCapabilities(actor, null),
  }
}

export function listUsers(actor, tenantId, params) {
  requirePermission(actor, tenantId, 'users:view')
  const capabilities = userCapabilities(actor, tenantId)
  if (tenantId && !workspaces.has(tenantId)) throw Object.assign(new Error('Workspace not found.'), { status: 404 })
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const results = [...accounts.values()].filter((user) =>
    user.tenantId === tenantId &&
    (!q || [user.name, user.userId, user.email].some((value) => value.toLowerCase().includes(q))) &&
    (!params.get('role') || grants(user).some(({ roleId }) => roleId === params.get('role'))) &&
    (!params.get('status') || status(user) === params.get('status')) &&
    (!params.get('location') || user.locations.includes(params.get('location'))) &&
    (params.get('expiring') !== '1' || isExpiring(user)),
  )
  const pages = Math.max(1, Math.ceil(results.length / 10))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page'))) || 1))
  return {
    rows: results.slice((page - 1) * 10, page * 10).map(publicAccount), total: results.length, page, pages,
    capabilities: workspaces.get(tenantId)?.status === 'Archived' ? { ...capabilities, invite: false, actions: [] } : capabilities, actorId: actor.id,
    title: workspaces.get(tenantId)?.name ?? 'Platform staff',
    locations: workspaceLocations(tenantId), units: workspaceUnits(tenantId), roles: rolesFor(tenantId).map(({ id, name }) => ({ id, name })),
  }
}

function isExpiring(user) {
  const time = expiresAt(user.expiry)
  return ['Active', 'Invited'].includes(status(user)) && time <= Date.now() + 30 * day
}

export function userOverview(actor) {
  requirePermission(actor, null, 'users:view')
  const rows = [...accounts.values()]
  return { total: rows.length, staff: rows.filter((user) => !user.tenantId).length, tenantUsers: rows.filter((user) => user.tenantId).length,
    mfaOff: rows.filter((user) => status(user) === 'Active' && !user.mfa && !user.mfaFixture).length,
    expiring: rows.filter(isExpiring).map(publicAccount),
  }
}

export function userHistory(actor, tenantId, userId) {
  requirePermission(actor, tenantId, 'audit:view')
  return history.filter((entry) => entry.tenantId === tenantId && (!userId || entry.resourceId === userId))
}

async function deliverInvitation(account, token) {
  const base = process.env.ASP_INVITE_BASE_URL
  const webhook = process.env.ASP_INVITE_EMAIL_WEBHOOK
  if (!webhook || !base) {
    localInviteOutbox.push({ to: account.email, path: '/accept-invitation/' + token, expires: account.inviteExpires })
    return
  }
  const url = new URL(webhook)
  const app = new URL(base)
  if (url.protocol !== 'https:' || app.protocol !== 'https:') throw new Error('Invitation email delivery requires HTTPS endpoints.')
  const result = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.ASP_INVITE_EMAIL_TOKEN ? { Authorization: 'Bearer ' + process.env.ASP_INVITE_EMAIL_TOKEN } : {}) },
    body: JSON.stringify({ to: account.email, name: account.name, link: new URL('/accept-invitation/' + token, app).href, expires: account.inviteExpires }),
    signal: AbortSignal.timeout(5000),
  })
  if (!result.ok) throw new Error('Invitation email could not be delivered.')
}

function newInviteToken(account) {
  const token = secretToken()
  account.inviteExpires = Date.now() + 7 * day
  invitations.set(digest(token), { account, expires: account.inviteExpires, secret: null, attempts: 0 })
  return token
}

async function createInvite(actor, tenantId, data) {
  const name = requireString(data.name, 'name')
  const userId = data.userId === undefined ? 'USR-' + randomUUID().slice(0, 13).replace('-', '').toUpperCase() : requireString(data.userId, 'user ID', 64)
  const email = requireString(data.email, 'email', 254).toLowerCase()
  const role = getRole(tenantId, data.role)
  if (!/^\S+@[^\s@]+\.\S+$/.test(email) || !role) throw new Error('Enter a valid email and role.')
  if ([...accounts.values()].some((user) => user.email === email || user.tenantId === tenantId && user.userId.toLowerCase() === userId.toLowerCase())) throw new Error('The email or user ID is already registered.')
  const expiry = expiryValue(data.expiry)
  if (expiresAt(expiry) <= Date.now()) throw new Error('Choose a future expiry date.')
  const unitId = data.unitId || null
  if (unitId && !workspaceUnits(tenantId).some(({ id }) => id === unitId)) throw new Error('Select a unit in this workspace.')
  const account = { id: randomUUID(), userId, name, email, role: role.name, roleId: role.id, tenantId, tenantName: 'Platform', unitId,
    locations: cleanLocations(tenantId, data.locations ?? []), state: 'Invited', expiry, lastLogin: null, mfa: null, invitedBy: actor.name, phone: optionalPhone(data.phone), avatar: profileImage(data.avatar), createdAt: new Date().toISOString() }
  assertAssignable(actor, tenantId, role, unitId)
  accounts.set(account.id, account)
  const token = newInviteToken(account)
  try {
    await deliverInvitation(account, token)
  } catch (error) {
    accounts.delete(account.id)
    invitations.delete(digest(token))
    throw error
  }
  audit(actor, 'Invitation issued', account, null, publicAccount(account), data.reason)
  return publicAccount(account)
}

export async function inviteUser(actor, tenantId, data) {
  if ('password' in data || 'mfa' in data) throw new Error('The recipient sets their password and MFA.')
  requirePermission(actor, tenantId, 'users:create')
  requirePermission(actor, tenantId, 'users:assign_role')
  if (tenantId && (!workspaces.has(tenantId) || workspaces.get(tenantId).status === 'Archived')) throw new Error('This workspace is read-only.')
  return createInvite(actor, tenantId, data)
}

const resending = new Set()

export async function resendUserInvitation(actor, tenantId, id, reason) {
  requirePermission(actor, tenantId, 'users:create')
  requirePermission(actor, tenantId, 'users:assign_role')
  const account = accounts.get(id)
  if (!account || account.tenantId !== tenantId || status(account) !== 'Invited' || workspaces.get(tenantId)?.status === 'Archived' || resending.has(id)) {
    throw new Error('This invitation is unavailable to resend.')
  }
  assertAssignable(actor, tenantId, getRole(tenantId, account.roleId), account.unitId)
  const previousExpiry = account.inviteExpires
  const token = newInviteToken(account)
  const key = digest(token)
  resending.add(id)
  try {
    await deliverInvitation(account, token)
    for (const [oldKey, entry] of invitations) {
      if (entry.account === account && oldKey !== key) invitations.delete(oldKey)
    }
    audit(actor, 'Invitation resent', account, { expires: previousExpiry }, { expires: account.inviteExpires }, reason)
    return publicAccount(account)
  } catch (error) {
    invitations.delete(key)
    account.inviteExpires = previousExpiry
    throw error
  } finally {
    resending.delete(id)
  }
}

export function revokeUserInvitation(actor, tenantId, id, reason) {
  requirePermission(actor, tenantId, 'users:create')
  requirePermission(actor, tenantId, 'users:assign_role')
  requireWorkspace(tenantId, true)
  const account = accounts.get(id)
  if (!account || account.tenantId !== tenantId || account.state !== 'Invited' || resending.has(id)) {
    throw new Error('This invitation is unavailable to revoke.')
  }
  assertAssignable(actor, tenantId, getRole(tenantId, account.roleId), account.unitId)
  const note = requireString(reason, 'reason', 500)
  const before = publicAccount(account)
  account.invitationRevokedAt = new Date().toISOString()
  account.state = 'Deactivated'
  for (const [key, entry] of invitations) if (entry.account === account) invitations.delete(key)
  audit(actor, 'Invitation revoked', account, before, publicAccount(account), note)
  return publicAccount(account)
}

export async function inviteTenantAdministrator(tenant, email) {
  const existing = [...accounts.values()].find((user) => user.email === email.toLowerCase())
  if (existing) {
    if (existing.tenantId === tenant.id && existing.role === 'Tenant Admin') return publicAccount(existing)
    throw new Error('The tenant administrator email is already registered.')
  }
  return createInvite({ ...previewAdmin, tenantId: tenant.id, role: 'Tenant Admin' }, tenant.id, { name: tenant.adminName ?? tenant.contact, userId: 'ADM-' + randomUUID().slice(0, 8), email, role: 'Tenant Admin' })
}

function lastAdminGuard(user, becomingUnavailable) {
  if (!becomingUnavailable || user.tenantId || user.role !== 'Super Admin' || status(user) !== 'Active') return
  if (![...accounts.values()].some((other) => other !== user && !other.tenantId && other.role === 'Super Admin' && status(other) === 'Active' && !other.expiry && other.mfa)) {
    throw new Error('At least one active Super Admin must remain available without an expiry date.')
  }
}

export function changeUser(actor, tenantId, id, data) {
  if ('password' in data || 'mfa' in data) throw new Error('The recipient sets their password and MFA.')
  const permission = Object.hasOwn(userActions, data.action) ? userActions[data.action] : null
  if (!permission) throw forbidden('Unknown user action.')
  requirePermission(actor, tenantId, permission)
  const user = accounts.get(id)
  if (!user || user.tenantId !== tenantId) throw Object.assign(new Error('User not found in this workspace.'), { status: 404 })
  if (workspaces.get(tenantId)?.status === 'Archived') throw new Error('This workspace is read-only.')
  if (actor.id !== user.id) {
    for (const { roleId, unitId } of grants(user)) {
      const role = getRole(tenantId, roleId)
      if (role) assertAssignable(actor, tenantId, role, unitId)
    }
  }
  const before = publicAccount(user)
  const action = data.action
  if (actor.id === user.id && ['suspend', 'deactivate'].includes(action)) throw new Error('You cannot suspend or deactivate your own account.')
  const reason = ['suspend', 'deactivate', 'reactivate'].includes(action) ? requireString(data.reason, 'reason', 500) : data.reason
  if (action === 'profile') {
    if (user.state === 'Deactivated') throw new Error('Deactivated users are read-only.')
    const name = requireString(data.name, 'name')
    const phone = Object.hasOwn(data, 'phone') ? optionalPhone(data.phone) : user.phone
    const avatar = Object.hasOwn(data, 'avatar') ? profileImage(data.avatar) : user.avatar
    Object.assign(user, { name, phone, avatar })
  } else if (action === 'expiry') {
    if (user.state === 'Deactivated') throw new Error('Deactivated users are read-only.')
    const expiry = expiryValue(data.expiry)
    if (expiry && expiresAt(expiry) <= Date.now()) throw new Error('Choose a future expiry date.')
    lastAdminGuard(user, Boolean(expiry))
    const cutoff = Math.min(expiresAt(user.expiry), expiresAt(expiry))
    for (const session of sessions.values()) {
      if (session.accountId === user.id) session.expires = Math.min(session.expires, cutoff)
    }
    user.expiry = expiry
  } else if (action === 'suspend' || action === 'deactivate') {
    if (user.state === 'Deactivated' || action === 'suspend' && status(user) !== 'Active') throw new Error('That status change is unavailable.')
    lastAdminGuard(user, true)
    user.state = action === 'suspend' ? 'Suspended' : 'Deactivated'
    revokeAll(user)
  } else if (action === 'reactivate') {
    if (status(user) !== 'Suspended') throw new Error('Only suspended users can be reactivated.')
    user.state = 'Active'
  } else if (action === 'terminate-session') {
    const match = [...sessions.entries()].find(([, session]) => session.id === data.sessionId && session.accountId === user.id && activeSession(session))
    if (!match) throw new Error('This session is unavailable.')
    sessions.delete(match[0])
  } else if (action === 'force-logout') {
    revokeAll(user)
  } else throw new Error('Unknown user action.')
  const after = publicAccount(user)
  audit(actor, { 'terminate-session': 'Session terminated', profile: 'User profile updated', expiry: 'Expiry changed', suspend: 'User suspended', deactivate: 'User deactivated', reactivate: 'User reactivated', 'force-logout': 'All sessions revoked' }[action], user, before, after, reason)
  return after
}

function getInvitation(token) {
  const entry = typeof token === 'string' && invitations.get(digest(token))
  if (!entry || entry.expires <= Date.now() || status(entry.account) !== 'Invited' || workspaces.get(entry.account.tenantId)?.status === 'Archived') throw new Error('This invitation is unavailable or has expired.')
  return entry
}

export function beginInvitation(token) {
  const entry = getInvitation(token)
  entry.secret ??= mfaSecret()
  return { email: entry.account.email, key: mfaSetupKey(entry.secret) }
}

export async function acceptInvitation({ token, password, code }, device) {
  const entry = getInvitation(token)
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) throw new Error('Use a password between 12 and 128 characters.')
  if (entry.attempts++ >= 10) throw new Error('Too many verification attempts.')
  const window = verifyMfa(openMfa(entry.secret), code)
  if (window === null) throw new Error('Enter a valid authenticator code.')
  const credentials = await hashPassword(password)
  if (getInvitation(token) !== entry) throw new Error('This invitation is no longer available.')
  const { account } = entry
  account.credentials = credentials
  account.mfa = entry.secret
  account.lastMfaWindow = window
  account.state = 'Active'
  invitations.delete(digest(token))
  account.invitationAcceptedAt = new Date().toISOString()
  account.passwordUpdatedAt = account.invitationAcceptedAt
  audit(account, 'Invitation accepted and MFA enrolled', account, { status: 'Invited' }, { status: 'Active', mfa: 'On' })
  return issueSession(account, device)
}

const loginAttempts = new Map()

export async function signInUser({ email, password, code }, device) {
  const address = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : ''
  const now = Date.now()
  for (const [key, value] of loginAttempts) if (value.until <= now) loginAttempts.delete(key)
  const attempts = loginAttempts.get(address) ?? { count: 0, until: now + 60_000 }
  if (++attempts.count > 8) throw new Error('Too many sign-in attempts. Try again shortly.')
  loginAttempts.set(address, attempts)
  const account = [...accounts.values()].find((user) => user.email === address)
  const approved = account && status(account) === 'Active' && await verifyPassword(password, account.credentials)
  const window = approved ? verifyMfa(openMfa(account.mfa), code, account.lastMfaWindow) : null
  const success = window !== null && status(account) === 'Active' && workspaces.get(account.tenantId)?.status !== 'Archived'
  if (account) account.loginHistory = [{ at: new Date(now).toISOString(), outcome: success ? 'Success' : 'Failure' }, ...(account.loginHistory ?? [])].slice(0, 20)
  if (!success) throw new Error('Sign-in failed. Check your credentials and authenticator code.')
  account.lastMfaWindow = window
  loginAttempts.delete(address)
  return issueSession(account, device)
}












