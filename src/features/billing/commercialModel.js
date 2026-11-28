export const billingModules = [
  ['billing','Billing Overview'], ['billing-plans','Plans Catalogue'], ['billing-subscriptions','Tenant Subscriptions'],
  ['billing-accounts','Billing Accounts'], ['billing-usage','Usage & Invoice Volume'],
  ['billing-invoices','Billing Invoices & Receipts'], ['billing-payments','Payment History'],
]
export const billingUrl = (module,id) => '/operations/' + module + (id ? '/' + encodeURIComponent(id) : '')
export const subscriptions = ['Trial','Active','Past Due','Suspended','Cancelled','Expired']
export const models = ['Group Billing','Individual Billing']
export const cycles = ['Monthly','Yearly']
export const features = ['ASP Portal','ERP integration','API access','SFTP','Advanced reporting']
export const limits = [
  ['users','Maximum users'], ['entities','Maximum legal entities'], ['invoices','Monthly invoice volume'],
  ['api','API quota'], ['storage','Storage limit (GB)'],
]
export const date = value => typeof value==='string' ? value.slice(0,10) : ''
export const money = (amount,currency='AED') => new Intl.NumberFormat('en-AE',{style:'currency',currency}).format(amount)
export const label = row => row?.legalName ?? row?.name ?? 'Unavailable'
export const record = (rows,id) => rows.find(row=>row.id===id)
export const accountName = (data,id) => record(data.accounts,id)?.name ?? 'Unavailable'
export const allowedBilling = (account,preview,permission) => preview || account?.permissions?.includes(permission)===true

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

export function subscriptionActions(subscription) {
  return ({
    Trial:['Change plan','Extend trial','Renew subscription','Suspend subscription','Cancel subscription'],
    Active:['Change plan','Renew subscription','Suspend subscription','Cancel subscription'],
    'Past Due':['Change plan','Renew subscription','Suspend subscription','Cancel subscription'],
    Suspended:['Reactivate subscription','Cancel subscription'],
    Expired:['Renew subscription','Cancel subscription'], Cancelled:[],
  })[subscription.status] ?? []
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
      features:features.filter(feature=>input.features?.includes(feature)),restrictions:input.restrictions}
  } else if (kind==='plans') {
    const status=action==='Activate plan'?'Active':'Inactive'
    if (target.status===status) throw new Error('Plan already has that status.')
    next={...target,status}
  } else if (kind==='accounts') {
    const { name,payerName,payerRef,agreement,model,tenantId }=input
    const linked=[...new Set(input.entityIds ?? [])]
    if (![name,payerName,payerRef,agreement].every(value=>String(value??'').trim()) || !models.includes(model) ||
      !record(entities,tenantId) || !linked.length || !linked.every(value=>record(entities,value))) throw new Error('Complete the billing account, payer and entity details.')
    if (!['Active','Inactive'].includes(input.status)) throw new Error('Choose a billing status.')
    if (input.status==='Active' && data.accounts.some(account=>account.id!==id && account.status==='Active' && account.entityIds.some(entity=>linked.includes(entity)))) throw new Error('A linked entity already has an active billing account.')
    if (model==='Individual Billing' && (linked.length!==1 || linked[0]!==tenantId)) throw new Error('Individual billing must link only the selected tenant entity.')
    next={...target,name,payerName,payerRef,agreement,model,tenantId,entityIds:linked,status:input.status}
  } else if (action==='Create subscription') {
    const plan=record(data.plans,input.planId), account=record(data.accounts,input.accountId)
    if (plan?.status!=='Active' || account?.status!=='Active') throw new Error('Choose an active plan and billing account.')
    if (data.subscriptions.some(row=>row.accountId===account.id && !['Cancelled','Expired'].includes(row.status))) throw new Error('This account already has a current subscription.')
    if (!input.start || !input.renewal || input.renewal<=input.start || !['Trial','Active'].includes(input.status)) throw new Error('Select a start date and a later renewal date.')
    next={accountId:account.id,planId:plan.id,rate:plan.price,cycle:plan.cycle,start:input.start,renewal:input.renewal,status:input.status}
  } else {
    if (!subscriptionActions(target).includes(action)) throw new Error('This action is unavailable for the current status.')
    if (action==='Change plan') {
      const plan=record(data.plans,input.planId)
      if (plan?.status!=='Active' || plan.id===target.planId) throw new Error('Choose a different active plan.')
      next={...target,planId:plan.id,rate:plan.price,cycle:plan.cycle}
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
  const event={id:crypto.randomUUID(),recordId:next.id,accountId:kind==='accounts'?next.id:next.accountId,action,actor:'Preview Super Admin',reason:input.reason,before:target?.status,after:next.status,priorPlan:target?.planId,plan:next.planId,priorRenewal:target?.renewal,renewal:next.renewal,at:now}
  return {...data,[kind]:create?[next,...data[kind]]:data[kind].map(row=>row.id===id?next:row),audit:[event,...data.audit]}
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
    const account=data.accounts.find(item=>item.entityIds.includes(row.entityId) && item.status==='Active')
    const subscription=data.subscriptions.find(item=>item.accountId===account?.id && ['Trial','Active','Past Due','Suspended'].includes(item.status))
    const plan=record(data.plans,subscription?.planId)
    const members = [...byEntity.values()].filter(item=>account?.entityIds.includes(item.entityId))
    const accountTotals = account ? members.reduce((sum,item)=>({invoices:sum.invoices+item.ar+item.ap,api:sum.api+item.api,storage:sum.storage+item.storage,users:sum.users+item.users,entities:account.entityIds.length}),{invoices:0,api:0,storage:0,users:0,entities:account.entityIds.length}) : undefined
    const multiplier=yearly?new Set(data.usage.filter(item=>item.month.startsWith(period+'-') && account?.entityIds.includes(item.entityId)).map(item=>item.month)).size || row.months:1
    const caps={invoices:plan?.invoices*multiplier,api:plan?.api*multiplier,storage:plan?.storage,users:plan?.users,entities:plan?.entities}
    const totals={invoices:row.ar+row.ap,api:row.api,storage:row.storage,users:row.users,entities:account?.entityIds.length}
    const combined=accountTotals ?? totals
    const ratios=Object.keys(caps).filter(key=>Number.isFinite(caps[key])).map(key=>caps[key]===0?combined[key]?Infinity:0:combined[key]/caps[key])
    return {...row,id:row.entityId,tenant:label(record(entities,row.entityId)),accountId:account?.id,plan:plan?.name,caps,totals,accountTotals,
      status:ratios.some(value=>value>1)?'Exceeded':ratios.some(value=>value>=.8)?'Near limit':ratios.length?'Within limits':'No plan limits'}
  })
}
