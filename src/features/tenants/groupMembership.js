import { useSyncExternalStore } from 'react'
import { billingFixtures } from '../billing/commercialFixtures.js'
import { recordDemoChange } from '../users/demoAudit.js'
import { juniperGroupMemberAdded } from './tenantPreviewData.js'

const key = 'asp-local-group-preview'
export const groupStatus = group => group?.status === 'Archived' ? 'Archived' : 'Active'
export const groupLimitMessage = 'Group plan allows up to 5 entities — upgrade the billing account or remove a member.'
const listeners = new Set()
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
function loadGroups() {
  const account = billingFixtures.accounts.find(row => row.id === 'DEMO-BA-01')
  const initial = { id: account.id, number: 'GRP-001', name: 'Juniper Group', parentId: account.tenantId, memberIds: ['sample-tenant-02', 'sample-tenant-03'],
    billingAccountId: account.id, createdAt: juniperGroupMemberAdded.at, memberJoined: { 'sample-tenant-02': juniperGroupMemberAdded.at }, audit: [juniperGroupMemberAdded], billParent: true }
  try {
    const payload = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    const saved = Array.isArray(payload) ? payload.filter(row => row?.id && Array.isArray(row.memberIds)) : []
    return saved.some(row => row?.id === initial.id)
      ? saved.map(row => row.id === initial.id ? { ...initial, ...row, name: row.name === 'Juniper group' ? initial.name : row.name } : row)
      : [initial, ...saved]
  } catch { /* Start with the test billing account membership. */ }
  return [initial]
}
let groups = loadGroups()
export const previewGroupsSnapshot = () => groups
export const usePreviewGroups = () => useSyncExternalStore(subscribe, previewGroupsSnapshot)
export const activeGroups = rows => rows.filter(row => !row.removed)
export const groupFor = (rows, id) => activeGroups(rows).find(group => group.parentId === id || group.memberIds.includes(id))
export const groupHref = id => '/super-admin/groups?' + new URLSearchParams({ group: id })

export function savePreviewGroups(next) {
  sessionStorage.setItem(key, JSON.stringify(next))
  groups = next
  listeners.forEach(listener => listener())
}

export function groupBilling(group, commercial) {
  const account = commercial.accounts.find(row => row.id === group?.billingAccountId && row.status === 'Active')
  const subscription = commercial.subscriptions.find(row => row.accountId === account?.id && !['Cancelled','Suspended'].includes(row.status))
  const plan = commercial.plans.find(row => row.id === subscription?.planId)
  return { account, subscription, plan, parentPaid: Boolean(group?.billParent && groupStatus(group) === 'Active' && plan?.code === 'GROUP') }
}

export function removeArchivedMembership(tenant, reason, actor) {
  const group = groupFor(groups, tenant.id)
  if (group && group.parentId !== tenant.id) changePreviewMembership(group.id, tenant, null, 'unlink', reason || 'Tenant archived', actor, null, true)
}

export function changePreviewMembership(groupId, tenant, parent, action, reason, actor = 'Preview Super Admin', plan, archived = false) {
  const group = activeGroups(groups).find(row => row.id === groupId)
  if (!group || !tenant || !reason.trim()) throw new Error('Choose a group and enter a reason.')
  const existing = groupFor(groups, tenant.id)
  if (action === 'link') {
    if (groupStatus(group) === 'Archived') throw new Error('Reactivate the group before adding members.')
    if (existing || tenant.status !== 'Active' || tenant.grant?.status === 'Revoked') throw new Error('Only active tenants without a group can be linked.')
    if (tenant.tin && tenant.tin === parent?.tin) throw new Error('This is a branch of the parent tenant, not a separate member.')
    if (!tenant.tin || !(tenant.participantId ?? tenant.participant) || (tenant.grant?.status ?? tenant.grantStatus) !== 'Active') throw new Error('Choose an Active tenant with its own Grant, TIN and Participant ID.')
    if (plan?.code === 'GROUP' && group.memberIds.length + 1 >= plan.entities) throw new Error(groupLimitMessage)
  } else if (action !== 'unlink' || existing?.id !== groupId || group.parentId === tenant.id) throw new Error('Only a group member can be removed.')
  const at = new Date().toISOString()
  const memberJoined = { ...group.memberJoined }
  if (action === 'link') memberJoined[tenant.id] = at
  else delete memberJoined[tenant.id]
  const details = { member: tenant.name, group: group.name }
  const event = { id: crypto.randomUUID(), at, actor, reason: reason.trim(), action: action === 'link' ? 'Group Member Added' : archived ? 'Member archived — removed from Group' : 'Group member unlinked',
    before: action === 'unlink' ? details : null, after: action === 'link' ? details : null, tenantId: tenant.id, resourceId: group.id }
  savePreviewGroups(groups.map(row => row.id === groupId ? { ...group, memberJoined,
    memberIds: action === 'link' ? [...group.memberIds, tenant.id] : group.memberIds.filter(id => id !== tenant.id),
    audit: [event, ...(group.audit ?? [])] } : row))
  recordDemoChange(event, 'Group', tenant.name)
}

