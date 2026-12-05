import { platformDefaults } from '../users/platformSettingsModel.js'

export const billingModules = [
  ['billing','Billing Overview'], ['billing-plans','Plans & Subscriptions'], ['billing-usage','Usage & Invoices'],
]
export const billingTabs = {
  'billing-plans': [['plans', 'Plans'], ['subscriptions', 'Subscriptions']],
  'billing-usage': [['usage', 'Usage'], ['invoices', 'ASP Invoices'], ['payments', 'Payments']],
}
export const legacyBilling = {
  'billing-subscriptions': ['billing-plans', 'subscriptions'],
  'billing-accounts': ['billing-plans', 'subscriptions'],
  'billing-invoices': ['billing-usage', 'invoices'],
  'billing-payments': ['billing-usage', 'payments'],
}
export function billingUrl(module, id, query) {
  const [page, section] = legacyBilling[module] ?? [module]
  const params = new URLSearchParams(query)
  if (section) params.set('section', section)
  return '/operations/' + page + (id ? '/' + encodeURIComponent(id) : '') + (params.size ? '?' + params : '')
}

export const subscriptions = ['Trial','Active','Past due','Suspended','Cancelled']
export const models = ['Group Billing','Individual Billing']
export const cycles = ['Monthly','Yearly']
export const entitlements = ['Invoices', 'FTA Reporting', 'Users & Roles', 'API Keys', 'Webhooks', 'ERP & SFTP', 'Certificates', 'Reports', 'Support SLA']
export const features = ['ASP Portal','API access','ERP integration','SFTP','Advanced reporting', ...entitlements]
export const limits = [
  ['users','Maximum users'], ['entities','Maximum legal entities'], ['invoices','Monthly invoice volume'],
  ['api','API quota'], ['storage','Storage limit (GB)'],
]
export const date = value => typeof value==='string' ? value.slice(0,10) : ''
export const money = (amount,currency='AED',options={}) => new Intl.NumberFormat('en-AE',{style:'currency',currency,...options}).format(amount)
export const label = row => row?.legalName ?? row?.name ?? 'Unavailable'
export const record = (rows,id) => rows.find(row=>row.id===id)
export const accountName = (data,id) => record(data.accounts,id)?.name ?? 'Unavailable'
export function allowedBilling(account, preview, permission) {
  if (preview) return true
  if (!account || account.tenantId) return false
  if (permission === 'billing:view') return ['Super Admin', 'Billing', 'Finance', 'Operations', 'Support', 'Auditor', 'Read-only Auditor'].includes(account.role) || account.permissions?.includes(permission) === true
  return ['Super Admin', 'Billing', 'Finance'].includes(account.role) && account.permissions?.includes(permission) === true
}

export const endDate = (value, cycle) => {
  const at=new Date(value+'T00:00:00Z')
  const day=at.getUTCDate()
  at.setUTCDate(1)
  at.setUTCMonth(at.getUTCMonth()+(cycle==='Yearly'?12:1))
  const max=new Date(Date.UTC(at.getUTCFullYear(),at.getUTCMonth()+1,0)).getUTCDate()
  at.setUTCDate(Math.min(day,max))
  return at.toISOString().slice(0,10)
}

export const monthlyRate = (subscription,plan) => (subscription?.rate ?? plan?.price ?? 0)/((subscription?.cycle ?? plan?.cycle)==='Yearly'?12:1)

export function subscriptionTargets(status) {
  if (status === 'Cancelled') return []
  if (status === 'Suspended') return ['Active', 'Cancelled']
  return ['Active', 'Past due'].includes(status) ? ['Suspended', 'Cancelled'] : ['Cancelled']
}

export function subscriptionActions(subscription) {
  if (subscription.status === 'Cancelled') return []
  return [...(['Trial', 'Active', 'Past due'].includes(subscription.status) ? ['Change plan'] : []), 'Update subscription']
}

export function commercialSnapshot(data, today = date(new Date().toISOString()), graceDays = platformDefaults.billing.graceDays) {
  const invoices = data.invoices.map(row => ({
    ...row, status: ['Paid', 'Draft', 'Overdue'].includes(row.status) ? row.status : row.due && row.due < today ? 'Overdue' : 'Draft',
  }))
  const subscriptions = data.subscriptions.map(row => {
    let status = row.status === 'Past Due' ? 'Past due' : row.status === 'Expired' ? 'Suspended' : row.status
    const overdue = invoices.filter(invoice => invoice.subscriptionId === row.id && invoice.status === 'Overdue' && invoice.due)
      .sort((a,b) => a.due.localeCompare(b.due))[0]
    const days = overdue ? (Date.parse(today) - Date.parse(overdue.due)) / 86400000 : 0
    const paid = invoices.some(invoice => invoice.subscriptionId === row.id && invoice.status === 'Paid' && invoice.issued >= row.start)
    if ((status === 'Trial' || status === 'Past due') && paid && !overdue && row.renewal >= today) status = 'Active'
    if (status === 'Active' && overdue) status = 'Past due'
    if (status === 'Past due' && days > graceDays) status = 'Suspended'
    const pending = row.pendingPlan
    const effective = pending?.effective && pending.effective <= today && status !== 'Cancelled'
    return { ...row, status: subscriptionsStatus(status), ...(effective ? {
      planId: pending.id, rate: pending.rate, cycle: pending.cycle, pendingPlan: null,
      periodStart: pending.effective, renewal: endDate(pending.effective, pending.cycle),
    } : {}) }
  })
  return { ...data, invoices, subscriptions }
}
const subscriptionsStatus = status => subscriptions.includes(status) ? status : 'Suspended'

export function tenantCommercial(data, id) {
  const accounts = data.accounts.filter(row => row.tenantId === id || row.entityIds.includes(id))
  const active = accounts.filter(row => row.status === 'Active')
  const subscription = data.subscriptions.find(row => active.some(account => account.id === row.accountId) && row.status !== 'Cancelled') ??
    data.subscriptions.find(row => accounts.some(account => account.id === row.accountId) && row.status === 'Cancelled')
  return { subscription, plan: record(data.plans, subscription?.planId), account: record(accounts, subscription?.accountId) }
}

export function freeQuota(data, entityId, today = date(new Date().toISOString())) {
  const quota = data.freeQuotas?.find(row => row.entityId === entityId)
  if (!quota?.tin || !/^\d{4}-\d{2}-\d{2}$/.test(quota?.signedAt ?? '') || !Number.isInteger(quota.annualLimit) || quota.annualLimit < 0 || quota.signedAt > today) return null
  const year = Number(today.slice(0,4))
  const anniversary = (value) => {
    const [,, day] = quota.signedAt.split('-').map(Number)
    const month = Number(quota.signedAt.slice(5,7))
    const end = new Date(Date.UTC(value, month, 0)).getUTCDate()
    return value + quota.signedAt.slice(4,8) + String(Math.min(day,end)).padStart(2,'0')
  }
  const period = today < anniversary(year) ? year - 1 : year
  const start = anniversary(period)
  const reset = anniversary(period + 1)
  const seen = new Set()
  const directions = quota.directions ?? []
  for (const entry of quota.exchanges ?? []) {
    if (entry.uuid && directions.includes(entry.direction) && entry.successful && !entry.retry && entry.at >= start && entry.at < reset && date(entry.at) <= today) seen.add(entry.uuid)
  }
  const confirmed = quota.snapshot?.start === start && Number.isFinite(quota.snapshot.used) ? quota.snapshot.used : null
  const observed = confirmed ?? (Array.isArray(quota.exchanges) ? seen.size : null)
  const used = observed === null ? null : Math.min(quota.annualLimit, Math.max(0, observed))
  return { used, limit: quota.annualLimit, remaining: used === null ? null : quota.annualLimit - used, reset }
}

export function updateCommercial(data, action, id, input, entities, now=new Date().toISOString()) {
  const kind = ['Create plan','Edit plan','Activate plan','Deactivate plan'].includes(action)?'plans':
    ['Create billing account','Edit billing account'].includes(action)?'accounts':'subscriptions'
  const target = record(data[kind],id)
  const create = ['Create plan','Create billing account','Create subscription'].includes(action)
  if (!create && !target) throw new Error('Record unavailable.')
  if (!String(input.reason ?? '').trim()) throw new Error('Enter a reason for this change.')
  let next = target
  if (['Create plan','Edit plan'].includes(action)) {
    const code = String(input.code ?? '').trim().toUpperCase(), name=String(input.name ?? '').trim()
    if (!code || !name || !cycles.includes(input.cycle) || data.plans.some(row=>row.id!==id && row.code===code)) throw new Error('Enter a unique plan code, name and billing cycle.')
    const numbers = Object.fromEntries(['price',...limits.map(([key])=>key)].map(key=>[key,String(input[key]??'').trim()===''?NaN:Number(input[key])]))
    if (Object.values(numbers).some(value=>!Number.isFinite(value)||value<0) || ['users','entities','invoices','api'].some(key=>!Number.isInteger(numbers[key]))) throw new Error('Enter valid prices and limits.')
    next={...target,name,code,cycle:input.cycle,...numbers,support:input.support,currency:'AED',status:target?.status ?? 'Active',
      features:features.filter(feature=>input.features?.includes(feature)),restrictions:input.restrictions,createdAt:target?.createdAt ?? now}
  } else if (kind==='plans') {
    const status=action==='Activate plan'?'Active':'Inactive'
    if (target.status===status) throw new Error('Plan already has that status.')
    if (status === 'Inactive' && ['START', 'GROUP'].includes(target.code) && input.confirm !== 'yes') throw new Error('Confirm plan deactivation.')
    next={...target,status}
  } else if (kind==='accounts') {
    const { name,payerName,payerRef,agreement,signedAt,model,tenantId }=input
    const linked=[...new Set(input.entityIds ?? [])]
    if (![name,payerName,payerRef,agreement,signedAt].every(value=>String(value??'').trim()) || !models.includes(model) ||
      !record(entities,tenantId) || !linked.length || !linked.every(value=>record(entities,value))) throw new Error('Complete the billing account, payer and entity details.')
    if (!['Active','Inactive'].includes(input.status)) throw new Error('Choose a billing status.')
    if (input.status==='Active' && data.accounts.some(account=>account.id!==id && account.status==='Active' && account.entityIds.some(entity=>linked.includes(entity)))) throw new Error('A linked entity already has an active billing account.')
    if (model==='Individual Billing' && (linked.length!==1 || linked[0]!==tenantId)) throw new Error('Individual billing must link only the selected tenant entity.')
    next={...target,name,payerName,payerRef,agreement,signedAt,model,tenantId,entityIds:linked,status:input.status}
  } else if (action==='Create subscription') {
    const plan=record(data.plans,input.planId), account=record(data.accounts,input.accountId)
    if (plan?.status!=='Active' || account?.status!=='Active') throw new Error('Choose an active plan and billing account.')
    if (data.subscriptions.some(row=>row.accountId===account.id && !['Cancelled','Expired'].includes(row.status))) throw new Error('This account already has a current subscription.')
    if (input.status === 'Trial' && plan.code !== 'START') throw new Error('Trial subscriptions use Starter.')
    if (!input.start || !input.renewal || input.renewal<=input.start || !['Trial','Active'].includes(input.status)) throw new Error('Select a start date and a later renewal date.')
    next={accountId:account.id,planId:plan.id,rate:plan.price,cycle:plan.cycle,start:input.start,renewal:input.renewal,status:input.status}
  } else {
    if (!subscriptionActions(target).includes(action)) throw new Error('This action is unavailable for the current status.')
    if (action==='Change plan') {
      const plan=record(data.plans,input.planId)
      if (plan?.status!=='Active' || plan.id===target.planId) throw new Error('Choose a different active plan.')
      const today = date(now)
      if (input.effective === 'next') {
        if (!target.renewal || target.renewal <= today) throw new Error('A future billing date is required to schedule a plan change.')
        next = { ...target, pendingPlan: { id:plan.id, rate:plan.price, cycle:plan.cycle, effective:target.renewal } }
      } else next = { ...target, planId:plan.id, rate:plan.price, cycle:plan.cycle, periodStart:today, renewal:endDate(today, plan.cycle), pendingPlan:null }
    } else if (action==='Update subscription') {
      const status = { 'Suspend subscription': 'Suspended', 'Cancel subscription': 'Cancelled', 'Reactivate subscription': 'Active' }[input.updateAction]
      if (!subscriptionTargets(target.status).includes(status)) throw new Error('Choose an available subscription status.')
      next = { ...target, status }
    } else if (action==='Extend trial' || action==='Renew subscription') {
      if (action==='Renew subscription' && record(data.accounts,target.accountId)?.status!=='Active') throw new Error('Activate the billing account before renewing.')
      if (!input.renewal || input.renewal<=target.renewal) throw new Error('Choose a date after the current renewal date.')
      next={...target,renewal:input.renewal,status:action==='Renew subscription'?'Active':target.status}
    } else {
      if (action==='Reactivate subscription' && record(data.accounts,target.accountId)?.status!=='Active') throw new Error('Activate the billing account before reactivating.')
      if (action==='Reactivate subscription' && target.renewal<date(now)) throw new Error('A subscription past its renewal date must be reviewed before reactivation.')
      next={...target,status:{'Suspend subscription':'Suspended','Reactivate subscription':'Active','Cancel subscription':'Cancelled'}[action]}
    }
  }
  next={...next,id:target?.id ?? 'DEMO-'+crypto.randomUUID().slice(0,8).toUpperCase()}
  const event={id:crypto.randomUUID(),recordId:next.id,accountId:kind==='accounts'?next.id:next.accountId,action,actor:'Preview Super Admin',reason:input.reason,before:target?.status,after:next.status,priorPlan:target?.planId,plan:next.pendingPlan?.id ?? next.planId,effective:next.pendingPlan?.effective,priorRenewal:target?.renewal,renewal:next.renewal,at:now}
  return {...data,[kind]:create?[next,...data[kind]]:data[kind].map(row=>row.id===id?next:row),audit:[event,...data.audit]}
}

export function accountOverage(data, account, plan, month) {
  if (!account || !Number.isFinite(plan?.invoices)) return null
  const usage = data.usage.filter(row => row.month === month && account.entityIds.includes(row.entityId))
  if (!usage.length) return null
  const total = usage.reduce((sum,row)=>sum + row.ar + row.ap,0)
  return { total, limit:plan.invoices, excess:Math.max(0,total-plan.invoices) }
}

export function usageRows(data,entities,period,yearly) {
  const byEntity=new Map()
  for(const row of data.usage) {
    if(!(yearly?row.month.startsWith(period+'-'):row.month===period)) continue
    const current=byEntity.get(row.entityId)
    byEntity.set(row.entityId,current?{
      ...current,ar:current.ar+row.ar,ap:current.ap+row.ap,api:current.api+row.api,months:current.months+1,
      ...(row.month>current.month?{month:row.month,storage:row.storage,users:row.users}:{}),
    }:{...row,months:1})
  }
  return [...byEntity.values()].map(row=>{
    const { account, plan, subscription } = tenantCommercial(data, row.entityId)
    const multiplier = yearly ? row.months : 1
    const caps={invoices:plan?.invoices*multiplier,api:plan?.api*multiplier,storage:plan?.storage,users:plan?.users,entities:plan?.entities}
    const totals={invoices:row.ar+row.ap,api:row.api,storage:row.storage,users:data.seats?.[row.entityId],entities:account?.entityIds.length}
    const accountVolume = account?.model === 'Group Billing' ? [...byEntity.values()].filter(item=>account.entityIds.includes(item.entityId)).reduce((sum,item)=>sum+item.ar+item.ap,0) : totals.invoices
    const ratios=['invoices','api','storage'].filter(key=>Number.isFinite(caps[key])).map(key=>{
      const volume = totals[key]
      return caps[key]===0 ? volume ? Infinity : 0 : volume/caps[key]
    })
    return {...row,id:row.entityId,groupVolume:account?.model==='Group Billing' ? accountVolume : undefined,tenant:label(record(entities,row.entityId)),accountId:account?.id,plan:subscription?.status === 'Trial' ? 'Trial' : plan?.name,caps,totals,free:record(entities,row.entityId)?.tin ? freeQuota(data,row.entityId) : null,
      status:ratios.some(value=>value>=1)?'Over limit':ratios.some(value=>value>=.8)?'Near limit':ratios.length?'Within limits':'No plan limits'}
  })
}
