import { groupStatus, previewGroupsSnapshot } from '../tenants/groupMembership.js'
import { readLocalTenantState } from '../tenants/localTenantState.js'
import { previewSeats } from '../users/previewPeople.js'
import { readPlatformPolicy } from '../users/platformPolicy.js'
import { billingFixtures } from './commercialFixtures.js'
import { recordDemoChange } from '../users/demoAudit.js'
import { commercialSnapshot, endDate, tenantCommercial } from './commercialModel.js'

const storageKey = 'asp-billing-commercial-preview'

function linkedBillingAccounts(data) {
  return data.accounts.map(account => {
    const groups = previewGroupsSnapshot()
    const group = groups.find(row => !row.removed && groupStatus(row) === 'Active' && row.billParent && row.billingAccountId === account.id)
    const groupAccount = account.model === 'Group Billing' && groups.some(row => row.parentId === account.tenantId)
    const subscription = data.subscriptions.find(row => row.accountId === account.id && !['Suspended', 'Cancelled'].includes(row.status))
    const parentPaid = data.plans.some(plan => plan.id === subscription?.planId && plan.code === 'GROUP')
    if (group && parentPaid) return { ...account, entityIds: [group.parentId, ...group.memberIds] }
    return groupAccount ? { ...account, entityIds: [account.tenantId] } : account
  })
}

export function readCommercial() {
  const { billing } = readPlatformPolicy()
  const seats = Object.fromEntries(readLocalTenantState().map(row => [row.id, previewSeats(row.id)]))
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (saved && ['plans','accounts','subscriptions','invoices','payments','usage','audit'].every(key => Array.isArray(saved[key]))) {
      const current = commercialSnapshot({ ...saved, seats, usage: billingFixtures.usage, freeQuotas: billingFixtures.freeQuotas,
        plans: saved.plans.map(row => row.id === 'DEMO-PLAN-START' && row.overageRate == null ? { ...row, overageRate: billingFixtures.plans[0].overageRate } : row),
        invoices: saved.invoices.map(row => {
          const id = row.number ?? row.id
          const issued = billingFixtures.invoices.find(invoice => invoice.id === id)
          return id === 'DEMO-BILL-002' && row.overageDocuments == null ? issued : { ...row, id }
        }),
        payments: saved.payments.map(row => ({ ...row, invoiceId: saved.invoices.find(invoice => invoice.id === row.invoiceId)?.number ?? row.invoiceId })) }, undefined, billing.graceDays)
      return { ...current, accounts: linkedBillingAccounts(current) }
    }
  } catch { /* Reopen from the preview fixtures. */ }
  const current = commercialSnapshot({ ...billingFixtures, seats }, undefined, billing.graceDays)
  return { ...current, accounts: linkedBillingAccounts(current) }
}

export function activatePreviewPlan(tenant, planId) {
  const data = readCommercial()
  if (tenant.status !== 'Active' || tenantCommercial(data,tenant.id).subscription) throw new Error('Choose a plan for an active tenant without a subscription.')
  const plan = data.plans.find(row=>row.id===planId && ['START','GROUP'].includes(row.code) && row.status==='Active')
  if (!plan) throw new Error('Choose Starter or Group.')
  const timestamp = new Date().toISOString()
  const start = timestamp.slice(0,10)
  const account = { id:crypto.randomUUID(),tenantId:tenant.id,entityIds:[tenant.id],name:tenant.name,
    model:plan.code==='GROUP'?'Group Billing':'Individual Billing',status:'Active' }
  const subscription = {id:crypto.randomUUID(),accountId:account.id,planId:plan.id,rate:plan.price,cycle:plan.cycle,start,renewal:endDate(start,plan.cycle),status:'Active'}
  const event = {id:crypto.randomUUID(),recordId:subscription.id,accountId:account.id,action:'Subscription created',actor:'Preview Super Admin',at:timestamp,after:'Active',plan:plan.id}
  saveCommercial({...data,accounts:[...data.accounts,account],subscriptions:[...data.subscriptions,subscription],audit:[event,...data.audit]})
  recordDemoChange({...event,tenantId:tenant.id},'Subscription & Billing',tenant.name)
  return subscription
}

export function saveCommercial(next) {
  sessionStorage.setItem(storageKey, JSON.stringify(next))
}
