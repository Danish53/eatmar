import { randomUUID } from 'node:crypto'

export const modules = [
  ['Users', [
    ['users:view', 'View accounts'], ['users:create', 'Invite accounts'], ['users:update', 'Update accounts'],
    ['users:suspend', 'Suspend accounts'], ['users:deactivate', 'Deactivate accounts'], ['users:reactivate', 'Reactivate accounts'],
    ['users:assign_role', 'Change role assignments'],
  ]],
  ['Roles', [
    ['roles:view', 'View roles'], ['roles:create', 'Create custom roles'], ['roles:update', 'Edit custom roles'],
    ['roles:delete', 'Remove custom roles'], ['roles:assign_permissions', 'Configure role permissions'],
  ]],
  ['Tenants and organization', [
    ['tenants:view', 'View tenant management'], ['tenants:details', 'Open tenant details'], ['tenants:onboard', 'Validate tenant onboarding'],
    ['tenants:approve', 'Approve tenants'], ['tenants:activate', 'Activate tenants'], ['tenants:suspend', 'Suspend tenants'],
    ['tenants:reactivate', 'Reactivate tenants'], ['tenants:archive', 'Archive tenants'], ['tenants:update', 'Edit tenants'],
    ['organization:manage', 'Edit organization profiles'], ['tax:request', 'Request tax identity changes'],
    ['tax:approve', 'Review tax identity changes'],
  ]],
  ['Invoices', [
    ['invoices:view', 'View invoice metadata'], ['invoices:view-sent', 'View sent invoice records'], ['invoices:view-received', 'View received invoice records'],
    ['invoices:create', 'Create invoices'], ['invoices:send', 'Send invoices'], ['invoices:receive', 'Receive invoices'],
    ['invoices:approve', 'Approve invoices'], ['invoices:retry', 'Retry eligible invoices'], ['invoices:export', 'Export invoices'],
  ]],
  ['Billing and reports', [
    ['billing:view', 'View subscriptions and billing'], ['billing:update', 'Update billing records'], ['billing:adjust', 'Adjust billing'],
    ['quota:view', 'View quotas'], ['quota:adjust', 'Adjust quotas'],
    ['reports:view', 'View reports'], ['reports:export', 'Export reports'],
  ]],
  ['Network and integrations', [
    ['peppol:view', 'View Peppol records'], ['peppol:monitor', 'Monitor Peppol delivery'], ['peppol:retry', 'Retry Peppol processing'],
    ['smp:view', 'View SMP metadata'], ['smp:monitor', 'Monitor SMP publication'], ['smp:manage', 'Manage SMP publication'],
    ['fta:view', 'View FTA statuses'], ['fta:monitor', 'Monitor FTA reporting'], ['fta:retry', 'Retry FTA processing'],
    ['integrations:manage', 'Manage integrations'], ['platform:configure', 'Configure the platform'],
    ['service_accounts:manage', 'Manage service accounts'],
  ]],
  ['Support', [
    ['support:view', 'View support tickets'], ['support:manage_tickets', 'Manage support tickets'], ['support:read_access', 'Start read-only support access'],
    ['support:request_write_access', 'Request emergency write access'], ['support:approve_write_access', 'Approve emergency write access'],
    ['support:revoke_access', 'Revoke support access'],
  ]],
  ['Audit and security', [
    ['audit:view', 'View audit events'], ['audit:export', 'Export audit events'], ['security:view', 'View security events'],
    ['security:manage_mfa', 'Reset MFA'], ['security:terminate_sessions', 'Terminate sessions'],
  ]],
].map(([name, items]) => ({ name, items }))

const permissionCodes = modules.flatMap(({ items }) => items.map(([code]) => code))
const tenantCodes = permissionCodes.filter((code) => [
  'users:', 'roles:', 'invoices:', 'reports:', 'organization:', 'audit:',
].some((prefix) => code.startsWith(prefix)) && code !== 'invoices:receive').concat('security:terminate_sessions')

const platform = {
  'Super Admin': permissionCodes,
  Operations: [
    'tenants:view', 'tenants:details', 'tenants:onboard', 'tenants:update', 'invoices:view', 'invoices:view-sent', 'invoices:view-received', 'invoices:retry',
    'peppol:view', 'peppol:monitor', 'peppol:retry', 'smp:view', 'smp:monitor', 'fta:view', 'fta:monitor', 'fta:retry',
    'support:view', 'support:manage_tickets', 'reports:view',
  ],
  Support: ['tenants:view', 'invoices:view', 'support:view', 'support:read_access', 'support:request_write_access'],
  Finance: ['tenants:view', 'billing:view', 'billing:update', 'billing:adjust', 'quota:view', 'quota:adjust', 'reports:view', 'reports:export'],
  'Auditor (Read-Only)': [
    'tenants:view', 'tenants:details', 'users:view', 'roles:view', 'invoices:view', 'billing:view', 'quota:view',
    'peppol:view', 'smp:view', 'fta:view', 'reports:view', 'audit:view', 'audit:export', 'security:view',
  ],
}

const tenant = {
  'Tenant Admin': tenantCodes,
  'Invoice Creator': ['invoices:create'],
  'Invoice Approver': ['invoices:approve', 'invoices:send'],
  'Accounts Payable': ['invoices:view-received', 'reports:view'],
  Viewer: ['invoices:view-sent', 'invoices:view-received', 'reports:view'],
}
const custom = new Map()

export function rolesFor(scope) {
  return [
    ...Object.entries(scope ? tenant : platform).map(([name, permissions]) => ({ id: name, name, permissions: [...permissions], standard: true, status: 'Active' })),
    ...(custom.get(scope) ?? []),
  ]
}

export function getRole(scope, id) {
  const legacy = scope ? id : ({ Billing: 'Finance', 'Read-only Auditor': 'Auditor (Read-Only)' })[id] ?? id
  return rolesFor(scope).find((role) => role.id === legacy)
}

export function grants(account) {
  const role = getRole(account.tenantId, account.roleId ?? account.role)
  return [
    { roleId: role?.id ?? account.roleId ?? account.role, unitId: account.unitId ?? null, primary: true },
    ...(account.assignments ?? []),
  ]
}

const readOnly = new Set(['view', 'details', 'view-sent', 'view-received', 'monitor', 'export'])

function allowsPlatformAction(primary, code) {
  const [module, action] = code.split(':')
  if (primary === 'Auditor (Read-Only)') return readOnly.has(action)
  if (primary === 'Support') return (code !== 'tenants:details' && readOnly.has(action)) || ['support:read_access', 'support:request_write_access'].includes(code)
  if (primary === 'Finance') return readOnly.has(action) || ['billing', 'quota'].includes(module)
  if (primary === 'Operations') return readOnly.has(action) || ['tenants', 'invoices', 'peppol', 'fta', 'support'].includes(module)
  return true
}

const managedUserScope = Symbol('managed user scope')

export function userManagementActor(actor, scope) {
  if (!scope || actor.tenantId || actor.previewOnly || !actor.mfa || (actor.roleId ?? actor.role) !== 'Super Admin') return actor
  return { ...actor, [managedUserScope]: scope }
}

function activePermissions(scope, id) {
  const role = getRole(scope, id)
  return role?.status !== 'Inactive' ? role?.permissions ?? [] : []
}

export function permissionsFor(account, scope, unitId = null) {
  if (scope && account[managedUserScope] === scope) {
    return new Set([...tenantCodes, 'security:view'])
  }
  if (account.tenantId !== scope) {
    if (!account.tenantId && scope && (account.roleId ?? account.role) === 'Super Admin' && !account.unitId) {
      return new Set(['roles:view', 'users:view', 'audit:view'])
    }
    return new Set()
  }
  const primary = getRole(scope, account.roleId ?? account.role)?.id
  const permissions = grants(account).flatMap(({ roleId, unitId: boundUnit }) =>
    !boundUnit || boundUnit === unitId ? activePermissions(scope, roleId) : [],
  )
  return new Set(scope ? permissions : permissions.filter((code) => allowsPlatformAction(primary, code)))
}

export function forbidden(message) {
  return Object.assign(new Error('Forbidden. ' + message), { status: 403 })
}

export function requirePermission(account, scope, permission, unitId = null) {
  if (!permissionsFor(account, scope, unitId).has(permission)) throw forbidden('This action requires ' + permission + '.')
}

export function assertAssignable(actor, scope, role, unitId = null) {
  if (role.id === 'Super Admin' && (actor.tenantId || (actor.roleId ?? actor.role) !== 'Super Admin')) {
    throw forbidden('Only a Super Admin can delegate the Super Admin role.')
  }
  const permitted = permissionsFor(actor, scope, unitId)
  if (!role.permissions.every((code) => permitted.has(code))) throw forbidden('You may only grant permissions you hold in this scope.')
}

export function saveRole(actor, scope, id, data) {
  requirePermission(actor, scope, id ? 'roles:update' : 'roles:create')
  requirePermission(actor, scope, 'roles:assign_permissions')
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (!name || name.length > 80 || !Array.isArray(data.permissions)) throw new Error('Enter a role name and choose permissions.')
  const available = scope ? tenantCodes : permissionCodes
  if (data.permissions.some((permission) => !available.includes(permission))) throw new Error('This scope does not support one or more permissions.')
  const role = id ? getRole(scope, id) : null
  if (id && (!role || role.standard)) throw forbidden('Copy a standard role to customize it.')
  if (rolesFor(scope).some((other) => other.id !== id && other.name.toLowerCase() === name.toLowerCase())) throw new Error('A role with this name already exists.')
  const description = data.description ?? role?.description ?? ''
  if (typeof description !== 'string' || description.length > 500) throw new Error('Enter a description of up to 500 characters.')
  const next = { id: id ?? randomUUID(), name, description: description.trim(), createdAt: role?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), status: role?.status ?? 'Active', permissions: [...new Set(data.permissions)], standard: false }
  if (role) assertAssignable(actor, scope, role)
  assertAssignable(actor, scope, next)
  if (role && role.name === next.name && (role.description ?? '') === next.description &&
    role.permissions.length === next.permissions.length && role.permissions.every(code => next.permissions.includes(code))) return role
  const existing = custom.get(scope) ?? []
  custom.set(scope, id ? existing.map((other) => other.id === id ? next : other) : [...existing, next])
  return next
}

export function changeRoleState(actor, scope, id, action) {
  requirePermission(actor, scope, action === 'delete' ? 'roles:delete' : 'roles:update')
  const role = getRole(scope, id)
  if (!role || role.standard) throw forbidden('System roles cannot be changed.')
  assertAssignable(actor, scope, role)
  const existing = custom.get(scope) ?? []
  const status = action === 'activate' ? 'Active' : 'Inactive'
  if (action !== 'delete' && role.status === status) return role
  const next = { ...role, status, updatedAt: new Date().toISOString() }
  custom.set(scope, action === 'delete' ? existing.filter(item => item.id !== id) : existing.map(item => item.id === id ? next : item))
  return action === 'delete' ? null : next
}

export function catalog(scope) {
  return modules.map(({ name, items }) => ({ name, items: items.filter(([code]) => !scope || tenantCodes.includes(code)) })).filter(({ items }) => items.length)
}


