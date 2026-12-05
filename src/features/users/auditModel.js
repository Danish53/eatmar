export const auditCategories = ['Tenant', 'User', 'Role', 'Subscription & Billing', 'Invoice', 'Group', 'System']
export const auditHeaders = ['Date/Time', 'Actor', 'Action', 'Category', 'Tenant', 'Before → After', 'Reason / Error', 'Result', 'Actions']
export const auditDenied = 'You do not have permission to view Audit Logs.'
const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })
export const auditTime = value => Number.isFinite(Date.parse(value)) ? formatter.format(new Date(value)).replace(/\b(am|pm)\b/i, part => part.toUpperCase()) : '—'
export const auditDay = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value))
const snapshot = value => value && typeof value === 'object' && !Array.isArray(value) ? value : value == null ? {} : { Value: value }
const stable = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item)
const fieldName = field => field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase())
export const auditValue = value => value == null || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value, (_key, item) => item ?? '—') : String(value)

export function changedFields(beforeValue, afterValue) {
  const before = snapshot(beforeValue), after = snapshot(afterValue)
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => stable(before[key] ?? null) !== stable(after[key] ?? null))
    .map(key => ({ id: key, field: fieldName(key), before: before[key], after: after[key] }))
}

const actions = {
  'Invitation issued': 'User invited', 'Invitation accepted and MFA enrolled': 'User accepted invite',
  'Role permissions updated': 'Role edited', 'Invite issued': 'Invite sent',
  'Invitation recorded': 'Invite sent', 'Invitation revoked': 'Invite revoked', 'Invitation removed': 'Invite deleted',
  'Invitation resend recorded': 'Invite resent', 'Activation approved': 'Tenant approved',
  'Company information updated': 'Tenant edited', 'Profile updated': 'Tenant edited', 'Organization profile updated': 'Tenant edited',
  'Change plan': 'Plan changed', 'Create subscription': 'Subscription created', 'Extend trial': 'Trial extended',
  'Renew subscription': 'Subscription renewed', 'Local FTA retry recorded': 'Invoice retry',
  'Group Member Added': 'Group member linked', 'Subsidiary linked': 'Group member linked', 'Parent company changed': 'Group member linked', 'Subsidiary moved to another parent': 'Group member unlinked',
}
const tenantStatus = { Active: 'Tenant reactivated', Suspended: 'Tenant suspended', Archived: 'Tenant archived' }
const allowedActions = new Set([
  'Tenant created', 'Tenant approved', 'Tenant suspended', 'Tenant reactivated', 'Tenant archived', 'Tenant edited', 'Invite sent', 'Invite resent', 'Invite revoked', 'Invite deleted',
  'User invited', 'User accepted invite', 'User suspended', 'User reactivated', 'User deactivated', 'User role assigned', 'User role removed', 'User MFA enabled', 'User expired', 'User invite resent', 'User invite revoked', 'Invitation expired',
  'Role created', 'Role copied', 'Role edited', 'Role activated', 'Role deactivated', 'Role deleted',
  'Subscription created', 'Plan created', 'Payment recorded', 'Activate plan', 'Deactivate plan', 'Plan changed', 'Trial extended', 'Subscription suspended', 'Subscription reactivated', 'Subscription cancelled', 'Subscription renewed', 'ASP invoice issued', 'ASP invoice paid', 'ASP invoice overdue',
  'Invoice created', 'Invoice submitted', 'FTA reporting failed', 'Invoice received', 'Invoice validated', 'Invoice sent', 'Invoice delivered', 'Invoice rejected', 'Invoice retry', 'Group created', 'Group updated', 'Group billing changed', 'Group archived', 'Group reactivated', 'Group deleted', 'Member archived — removed from Group', 'Group member linked', 'Group member unlinked', 'Group renamed',
  'API key revoked', 'Support ticket created', 'Support ticket assigned', 'Support ticket priority changed', 'Support ticket status changed', 'Support reply sent', 'Support internal note added',
  'Login failed', 'MFA setup required', 'Audit logs exported', 'Platform settings updated', 'Grant revoked', 'Monitoring alert acknowledged', 'Monitoring alert resolved',
])
const subscriptionStatus = { Active: 'Subscription reactivated', Suspended: 'Subscription suspended', Cancelled: 'Subscription cancelled' }

export function normalizeAudit(event, source, tenantName) {
  const original = event.action
  if (typeof original !== 'string' || !Number.isFinite(Date.parse(event.at))) return null
  let action = actions[original] ?? original
  let category = source
  if (original === 'Status changed' && source === 'Tenant') {
    action = ['Pending Approval', 'In Onboarding'].includes(event.before) && event.after === 'Active' ? 'Tenant approved' : tenantStatus[event.after] ?? original
  } else if (original === 'Update subscription') {
    action = subscriptionStatus[event.after] ?? original
  } else if (source === 'User') {
    if (/^(Role assigned|Primary role changed):/.test(original)) action = 'User role assigned'
    else if (/^Role removed:/.test(original)) action = 'User role removed'
    else if (original.startsWith('Role ')) category = 'Role'
    if (original === 'Invitation revoked') action = 'User invite revoked'
    if (original === 'Invitation resent') action = 'User invite resent'
    if (['Login failed', 'MFA setup required', 'Audit logs exported', 'Platform settings updated'].includes(original)) category = 'System'
  }
  if (!allowedActions.has(action)) return null
  if (action.startsWith('Group ')) category = 'Group'
  if (action === 'Invoice retry') category = 'Invoice'
  const commercial = source === 'Subscription & Billing'
  const before = commercial ? { Status: event.before, Plan: event.priorPlan, Renewal: event.priorRenewal } : ['Status changed', 'Activation approved'].includes(original) ? { Status: event.before } : event.before
  const after = commercial ? { Status: event.after, Plan: event.plan, Renewal: event.renewal } : ['Status changed', 'Activation approved'].includes(original) ? { Status: event.after } : event.after
  const changes = changedFields(before, after)
  if (!changes.length && !event.error && event.result !== 'Failed') return null
  return { id: event.id, at: event.at, actor: !event.actor || event.actorId === 'system' ? 'System (automatic)' : event.actor,
    actorEmail: event.actorEmail, actorRole: event.actorRole, action, category, tenantId: event.tenantId ?? null,
    tenant: tenantName || (event.tenantId ? 'Tenant ' + event.tenantId : 'Platform'), changes,
    reason: event.reason, result: event.result ?? (event.error ? 'Failed' : 'Success'), error: event.error,
    code: event.code,
    sourceEvent: event.sourceEvent, invoiceNumber: event.invoiceNumber,
    resourceId: event.resourceId ?? event.recordId, roleId: event.roleId }
}

export function auditTransition(row) {
  const change = row.changes.find(item => item.id === (row.action === 'Plan changed' ? 'Plan' : 'Status') || item.id === 'status') ?? row.changes[0]
  return change ? auditValue(change.before) + ' → ' + auditValue(change.after) : '—'
}

export const auditMessage = row => [...new Set([row.reason, row.result === 'Failed' ? row.error : null].filter(Boolean))].join('\n') || '—'

const routineActions = new Set(['Invite resent', 'User invite resent', 'Invitation expired'])
export const isAspAuditEvent = row => row.result === 'Failed' || !routineActions.has(row.action)

export function auditCsv(rows) {
  const escape = value => {
    const text = String(value ?? '')
    return '"' + (/^[\s]*[=+@\-]/.test(text) && text !== '—' ? "'" + text : text).replaceAll('"', '""') + '"'
  }
  return [auditHeaders, ...rows.map(row => [auditTime(row.at), [row.actor, row.actorEmail].filter(Boolean).join('\n'), row.action, row.category, row.tenant,
    auditTransition(row), auditMessage(row), row.result, ''])].map(row => row.map(escape).join(',')).join('\r\n')
}
