import { useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { cycles, endDate, features, label, limits, models, money, monthlyRate, record } from './commercialModel.js'

export default function CommercialDialog({ action, row, data, entities, close, save }) {
  const [error,setError]=useState('')
  const [planId,setPlanId]=useState(row?.planId ?? '')
  const [billingModel,setBillingModel]=useState(row?.model ?? 'Individual Billing')
  const [tenantId,setTenantId]=useState(row?.tenantId ?? '')
  const [start,setStart]=useState('')
  const [renewal,setRenewal]=useState('')
  const plan=record(data.plans,planId)
  const currentRate=monthlyRate(row,record(data.plans,row?.planId))
  const proposedRate=monthlyRate(null,plan)
  const editingPlan=['Create plan','Edit plan'].includes(action)
  const planFeatures = features.filter(feature => feature !== 'Advanced reporting' || row?.features?.includes(feature))
  const editingAccount=['Create billing account','Edit billing account'].includes(action)
  const creatingSubscription=action==='Create subscription'
  const renewalAction=['Extend trial','Renew subscription'].includes(action)
  const availablePlans=data.plans.filter(item=>item.status==='Active' && (action!=='Change plan'||item.id!==row?.planId))
  const input=(name,title,value='',options={})=><label key={name}>{title}<input name={name} defaultValue={value ?? ''} maxLength={150} {...options} /></label>
  const select=(name,title,rows,value='')=><label>{title}<select name={name} defaultValue={value} required><option value="">Select</option>{rows.map(item=>{
    const [id,label]=Array.isArray(item)?item:[item,item]
    return <option key={id} value={id}>{label}</option>
  })}</select></label>

  function submit(event) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const values=Object.fromEntries([...form].map(([key,value])=>[key,value.trim()]))
    values.features=form.getAll('features')
    values.entityIds=billingModel==='Individual Billing'?[tenantId]:form.getAll('entityIds')
    try {save(action,row?.id,values)} catch(failure) {setError(failure.message)}
  }

  return <UserDialog title={action} showClose className={editingPlan?'tenant-invite-dialog billing-plan-dialog':'billing-dialog'} close={close} error={error} submit={submit} label={action.startsWith('Create')?'Create':'Save change'}>
    {row&&<strong>{row.name ?? row.id}{row.status?' · '+row.status:''}</strong>}
    {editingPlan&&<>
      <div className="billing-form-grid billing-plan-grid">
        {input('name','Plan name',row?.name,{required:true})}{input('code','Plan code',row?.code,{required:true})}
        {select('cycle','Billing cycle',cycles,row?.cycle ?? 'Monthly')}{input('price','Price (AED)',row?.price,{type:'number',min:0,step:.01,required:true})}
        {limits.map(([key,title])=>input(key,title,row?.[key],{type:'number',min:0,step:key==='storage'?.01:1,required:true}))}
        {input('support','Support tier',row?.support,{required:true})}
      </div>
      <fieldset className="billing-checks billing-plan-features"><legend>Included features</legend>{planFeatures.map(feature=><label className="billing-check" key={feature}><input name="features" type="checkbox" value={feature} defaultChecked={row?.features?.includes(feature)} />{feature}</label>)}</fieldset>
      <label>Restrictions<textarea name="restrictions" rows={2} maxLength={500} defaultValue={row?.restrictions} /></label>
    </>}
    {editingAccount&&<>
      <div className="billing-form-grid">
        {input('name','Billing account name',row?.name,{required:true})}{input('payerName','Subscription payer name',row?.payerName,{required:true})}
        {input('payerRef','Payer reference',row?.payerRef,{required:true})}{input('agreement','Commercial agreement',row?.agreement,{required:true})}
        {input('signedAt','Agreement date',row?.signedAt,{type:'date',required:true})}
        <label>Tenant / customer group<select name="tenantId" required value={tenantId} onChange={event=>setTenantId(event.target.value)}><option value="">Select a tenant</option>{entities.map(entity=><option key={entity.id} value={entity.id}>{label(entity)}</option>)}</select></label>
        <label>Billing model<select name="model" value={billingModel} onChange={event=>setBillingModel(event.target.value)}>{models.map(model=><option key={model}>{model}</option>)}</select></label>
        {select('status','Billing status',['Active','Inactive'],row?.status ?? 'Active')}
      </div>
      {billingModel==='Group Billing'&&<fieldset className="billing-checks"><legend>Legal entities covered by the agreement</legend>
        {entities.map(entity=><label key={entity.id} className="billing-check"><input type="checkbox" name="entityIds" value={entity.id} defaultChecked={row?.entityIds?.includes(entity.id)} />{label(entity)}</label>)}
      </fieldset>}
    </>}
    {(creatingSubscription||action==='Change plan')&&<div className="billing-form-grid">
      {creatingSubscription&&select('accountId','Billing account',data.accounts.filter(account=>account.status==='Active').map(account=>[account.id,account.name]))}
      <label>{creatingSubscription?'Assign plan':'New plan'}<select name="planId" required value={planId||''} onChange={event=>{setPlanId(event.target.value);setRenewal('')}}><option value="">Select an active plan</option>{availablePlans.map(item=><option key={item.id} value={item.id}>{item.name} · {item.cycle}</option>)}</select></label>
      {creatingSubscription&&<>
        <label>Start date<input name="start" type="date" value={start} onChange={event=>{setStart(event.target.value);setRenewal('')}} required /></label>
        <label>Renewal date<input name="renewal" type="date" value={renewal || (start&&plan?endDate(start,plan.cycle):'')} onChange={event=>setRenewal(event.target.value)} required /></label>
        {select('status','Subscription status',['Trial','Active'],'Trial')}
      </>}
    </div>}
    {action === 'Change plan' && <p className="tenant-muted">Plan entitlements update immediately in Test preview.</p>}
    {action==='Change plan' && plan && plan.id!==row.planId && <p className="tenant-muted">{proposedRate>currentRate?'Upgrade':proposedRate<currentRate?'Downgrade':'Plan change'} ? {money(currentRate)} to {money(proposedRate)} per month equivalent.</p>}
    {renewalAction&&<>{input('renewal','New renewal date',action==='Renew subscription'&&row?.renewal?endDate(row.renewal,row.cycle ?? plan?.cycle):'',{type:'date',required:true})}<p className="tenant-muted">Current renewal {row.renewal}</p></>}
    {['Suspend subscription','Cancel subscription','Deactivate plan'].includes(action)&&<p className="status-warning">Confirm this status change for {row.name ?? row.id}.</p>}
    <label>Reason<textarea name="reason" rows={2} maxLength={500} required /></label>
  </UserDialog>
}
