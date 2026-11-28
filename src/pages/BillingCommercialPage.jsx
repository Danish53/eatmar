import { previewFixtures } from '../app/previewMode.js'
import { useState } from 'react'
import { ArrowLeft, Eye, Plus } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import CommercialDialog from '../features/billing/CommercialDialog.jsx'
import { accountName, allowedBilling, billingModules, billingUrl, features, label, limits, money, monthlyRate, record, subscriptionActions, subscriptions, updateCommercial, usageRows } from '../features/billing/commercialModel.js'
import { billingFixtures, billingMonth } from '../features/billing/commercialFixtures.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { readManagedAccount } from '../features/users/api.js'
import '../styles/tenants.css'
import '../styles/tenantDirectory.css'
import '../styles/billingCommercial.css'

const storageKey='asp-billing-commercial-preview'
const dash='—'
const summaryTabs=['Overview','Subscription Details','Billing Account','Linked Tenants / Legal Entities','Plan & Entitlements','Usage History','Billing Invoices','Payment History','Audit Timeline']
const kindByRoute={
  'billing-plans':'plans','billing-subscriptions':'subscriptions','billing-accounts':'accounts','billing-usage':'usage',
  'billing-invoices':'invoices','billing-payments':'payments',
}
const routeByKind=Object.fromEntries(Object.entries(kindByRoute).map(([key,value])=>[value,key]))
const statuses={plans:['Active','Inactive'],accounts:['Active','Inactive'],subscriptions,invoices:['Paid','Pending','Overdue','Failed','Refunded'],payments:['Paid','Pending','Overdue','Failed','Refunded'],usage:['Within limits','Near limit','Exceeded','No plan limits']}

function readCommercial() {
  try {
    const value=JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if(value && ['plans','accounts','subscriptions','invoices','payments','usage','audit'].every(key=>Array.isArray(value[key]))) return value
  } catch { /* Reopen from the preview fixtures. */ }
  return billingFixtures
}

function Status({ value }) {
  const tone=['Active','Paid','Within limits'].includes(value)?'good':['Cancelled','Failed','Exceeded','Overdue','Expired'].includes(value)?'bad':['Past Due','Trial','Pending','Near limit','Suspended'].includes(value)?'warn':''
  return <span className={'billing-status '+tone}>{value ?? 'Unavailable'}</span>
}
function Facts({ items }) {
  return <dl className="tenant-facts billing-facts">{items.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value===undefined || value===null || value===''?dash:value}</dd></div>)}</dl>
}
const col=(id,label,render)=>({id,label,render:render ?? (row=>row[id] ?? dash)})
function Table({ title,rows,columns }) {
  return <DataTable className="tenant-table billing-table" label={title} rows={rows} columns={columns} emptyMessage="No records match this view." />
}
const accountOf=(kind,row,data)=>kind==='accounts'?row:record(data.accounts,row.accountId)
function relatedLink(kind,id,labelIfMissing=dash) {
  return id ? <Link to={billingUrl(routeByKind[kind],id)}>{labelIfMissing===dash?id:labelIfMissing}</Link> : labelIfMissing
}
function columnsFor(kind,data,entities) {
  const state=col('status','Status',row=><Status value={row.status} />)
  const price=col('amount','Amount',row=>money(row.amount,row.currency))
  const account=col('account','Billing account',row=>accountName(data,row.accountId))
  return {
    plans:[col('name','Plan name'),col('code','Code'),col('cycle','Billing cycle'),col('price','Price',row=>money(row.price,row.currency)),...limits.map(([key,title])=>col(key,title)),col('support','Support tier'),state],
    subscriptions:[col('id','Subscription ID'),col('tenant','Tenant / group',row=>label(record(entities,accountOf(kind,row,data)?.tenantId))),col('payer','Subscription payer',row=>accountOf(kind,row,data)?.payerName ?? dash),col('plan','Assigned plan',row=>label(record(data.plans,row.planId))),col('model','Billing model',row=>accountOf(kind,row,data)?.model ?? dash),col('start','Start date'),col('renewal','Renewal date'),state],
    accounts:[col('name','Billing account'),col('tenant','Tenant / group',row=>label(record(entities,row.tenantId))),col('payer','Subscription payer',row=>row.payerName),col('model','Billing model'),col('entities','Linked legal entities',row=>row.entityIds.length),col('subscription','Current subscription',row=>data.subscriptions.find(item=>item.accountId===row.id&&!['Expired','Cancelled'].includes(item.status))?.id ?? dash),state],
    usage:[col('tenant','Tenant / legal entity'),col('plan','Assigned plan'),col('total','Total invoices',row=>row.totals.invoices),col('ar','AR invoices'),col('ap','AP invoices'),col('volume','Volume / period limit',row=>usagePair(row,'invoices')),col('api','API requests used'),col('apiRemaining','API quota remaining',row=>remaining(row,'api')),col('storage','Storage used (GB)'),col('storageRemaining','Storage remaining (GB)',row=>remaining(row,'storage')),col('users','Active users'),col('userLimit','Account users / limit',row=>usagePair(row,'users')),col('entities','Entities used / limit',row=>usagePair(row,'entities')),state],
    invoices:[col('number','Billing invoice'),account,col('subscriptionId','Subscription'),col('issued','Invoice date'),col('due','Due date'),price,col('currency','Currency'),state],
    payments:[col('id','Payment reference'),account,col('subscriptionId','Subscription'),col('invoice','Related invoice',row=>record(data.invoices,row.invoiceId)?.number ?? dash),col('paidAt','Payment date'),price,col('method','Method'),col('transaction','Transaction reference'),state],
  }[kind]
}
const measure=(row,key)=>row.accountTotals?.[key] ?? row.totals[key]
const usagePair=(row,key)=>row.totals[key]==null?dash:measure(row,key)+' / '+(Number.isFinite(row.caps[key])?row.caps[key]:dash)
const remaining=(row,key)=>Number.isFinite(row.caps[key])?Math.max(0,row.caps[key]-measure(row,key)):dash
const dateFor=(row)=>row.issued ?? row.paidAt ?? row.start ?? row.month

export default function BillingCommercialPage({ module }) {
  const local=useLocalTenants()
  const { recordId }=useParams()
  const [params,setParams]=useSearchParams()
  const [data,setData]=useState(readCommercial)
  const [dialog,setDialog]=useState(null)
  const [notice,setNotice]=useState('')
  const preview=isTenantPreview()
  const account=readManagedAccount()
  const can=(permission)=>allowedBilling(account,preview,permission)
  const demo=preview&&previewFixtures
  const kind=kindByRoute[module]
  const title=billingModules.find(([key])=>key===module)?.[1]
  const entities=local.filter(row=>row.legalEntityId&&row.status!=='Archived')
  const yearly=params.get('interval')==='year'
  const period=params.get('period') ?? (yearly?billingMonth.slice(0,4):billingMonth)
  const usage=usageRows(data,entities,period,yearly)
  const allRows=kind==='usage'?usage:data[kind] ?? []
  const selected=record(allRows,recordId)
  const createAction={plans:'Create plan',accounts:'Create billing account',subscriptions:'Create subscription'}[kind]
  const open=(action,row)=>setDialog({action,row})
  function save(action,id,input) {
    const permission=['Extend trial','Renew subscription'].includes(action)?'billing:adjust':'billing:update'
    if (!demo || !can(permission)) throw new Error('Billing updates require the authorized preview workspace.')
    const next=updateCommercial(readCommercial(),action,id,input,entities)
    sessionStorage.setItem(storageKey,JSON.stringify(next))
    setData(next);setDialog(null);setNotice('Billing change recorded in this browser.')
  }
  if(!can('billing:view')) return <PageState type="error" message="Your permissions do not include billing." />
  if(!demo) return <div className="tenants-view"><PageHeader title={title} /><PageState message="Billing data connection unavailable." /></div>
  if(recordId&&!selected) return <div className="tenants-view"><Link className="tenant-back" to={billingUrl(module)}><ArrowLeft size={15} /> Back to {title}</Link><PageState type="error" message="Billing record unavailable for the selected period." /></div>
  const shared={data,entities,usage,params,setParams,open,can}
  return <div className="tenants-view super-tenants billing-workspace">
    {selected&&<Link className="tenant-back" to={billingUrl(module)+(kind==='usage'?'?'+new URLSearchParams({interval:yearly?'year':'month',period}):'')}><ArrowLeft size={15} aria-hidden="true" /> Back to {title}</Link>}
    <PageHeader title={selected ? selected.name ?? selected.number ?? selected.tenant ?? selected.id : title}
      actions={!kind ? <nav className="tenant-actions" aria-label="Billing records">
        {billingModules.filter(([id])=>['billing-accounts','billing-invoices','billing-payments'].includes(id)).map(([id,name])=><Link key={id} className="tenant-secondary" to={billingUrl(id)}>{name}</Link>)}
      </nav> : !selected&&createAction&&can('billing:update')&&<button type="button" className="tenant-primary" onClick={()=>open(createAction)}><Plus size={15} />{createAction}</button>} />
    <p className="billing-preview" role="note">Development preview · Sample billing records</p>
    {notice&&<p className="company-success" role="status">{notice}</p>}
    {!kind ? <Overview {...shared} /> : selected ? <Details {...shared} kind={kind} row={selected} /> :
      <Directory {...shared} {...{kind,title,module,allRows,yearly,period}} />}
    {dialog&&<CommercialDialog key={dialog.action+dialog.row?.id} {...dialog} data={data} entities={entities} close={()=>setDialog(null)} save={save} />}
  </div>
}

function Directory({ kind,title,module,allRows,data,entities,yearly,period,params,setParams }) {
  const q=(params.get('q') ?? '').trim().toLowerCase()
  const status=params.get('status') ?? '', tenant=params.get('tenant') ?? ''
  const from=params.get('from') ?? '', to=params.get('to') ?? ''
  const invalid=Boolean(from&&to&&from>to)
  const columns=columnsFor(kind,data,entities)
  const results=allRows.filter(row=>{
    const account=accountOf(kind,row,data)
    const date=dateFor(row)
    const matchesTenant=!tenant||row.entityId===tenant||account?.tenantId===tenant||account?.entityIds.includes(tenant)
    const keywords=[row.id,row.name,row.number,row.code,row.tenant,row.transaction,account?.name,account?.payerName,label(record(entities,account?.tenantId)),record(data.plans,row.planId)?.name]
    return !invalid&&(!status||row.status===status)&&matchesTenant&&(!q||keywords.some(value=>String(value??'').toLowerCase().includes(q)))&&(!from||date>=from)&&(!to||date<=to)
  }).sort((a,b)=>params.get('sort')==='oldest'?String(dateFor(a)??'').localeCompare(String(dateFor(b)??'')):params.get('sort')==='name'?String(a.name??a.number??a.id).localeCompare(String(b.name??b.number??b.id)):String(dateFor(b)??'').localeCompare(String(dateFor(a)??'')))
  const pages=Math.max(1,Math.ceil(results.length/10))
  const page=Math.min(pages,Math.max(1,Math.floor(Number(params.get('page'))||1)))
  function filter(key,value) {
    const next=new URLSearchParams(params)
    if(key!=='page') next.delete('page')
    if(key==='interval') next.delete('period')
    if(value) next.set(key,value)
    else next.delete(key)
    setParams(next,{replace:key==='q'})
  }
  const periods=[...new Set(data.usage.map(row=>yearly?row.month.slice(0,4):row.month))].sort().reverse()
  return <section className="panel tenant-list-panel">
    <div className="tenant-filters billing-filters">
      <label>Search<input type="search" value={params.get('q')??''} onChange={event=>filter('q',event.target.value)} placeholder="Search by reference or name" /></label>
      {kind!=='plans'&&<label>Tenant<select value={tenant} onChange={event=>filter('tenant',event.target.value)}><option value="">All tenants</option>{entities.map(row=><option key={row.id} value={row.id}>{label(row)}</option>)}</select></label>}
      <label>Status<select value={status} onChange={event=>filter('status',event.target.value)}><option value="">All</option>{statuses[kind].map(value=><option key={value}>{value}</option>)}</select></label>
      {['invoices','payments','subscriptions'].includes(kind)&&<>
        <label>From<input type="date" value={from} onChange={event=>filter('from',event.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={event=>filter('to',event.target.value)} /></label>
      </>}
      {kind==='usage'&&<>
        <label>Interval<select value={yearly?'year':'month'} onChange={event=>filter('interval',event.target.value)}><option value="month">Monthly</option><option value="year">Yearly</option></select></label>
        <label>Period<select value={period} onChange={event=>filter('period',event.target.value)}>{periods.map(value=><option key={value}>{value}</option>)}</select></label>
      </>}
      <label>Sort by<select value={params.get('sort')??''} onChange={event=>filter('sort',event.target.value)}><option value="">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name or reference</option></select></label>
      <button type="button" className="tenant-secondary" onClick={()=>setParams({})}>Clear filters</button>
    </div>
    {invalid&&<p role="alert" className="form-error">Choose a start date on or before the end date.</p>}
    {kind==='usage'&&<p className="tenant-muted billing-usage-hint">Usage is recorded per legal entity. Remaining quota and warnings compare the billing account’s combined usage with its plan.</p>}
    <Table title={title} rows={results.slice((page-1)*10,page*10)} columns={[...columns,col('actions','Actions',row=><Link className="tenant-row-action" to={billingUrl(module,row.id)+(kind==='usage'?'?'+new URLSearchParams({interval:yearly?'year':'month',period}):'')} aria-label={'View details for '+(row.name ?? row.number ?? row.id)} title="View details"><Eye size={15} /></Link>)]} />
    <footer className="tenant-pagination"><span>{results.length} records · Page {page} of {pages}</span><div><button type="button" disabled={page<=1} onClick={()=>filter('page',page-1)}>Previous</button><button type="button" disabled={page>=pages} onClick={()=>filter('page',page+1)}>Next</button></div></footer>
  </section>
}

function Trend({ title, points, format=String }) {
  const max=Math.max(1,...points.map(([,value])=>value))
  return <section className="panel billing-panel"><h2>{title}</h2>{points.length?<ul className="billing-trend">{points.map(([period,value])=><li key={period}><span>{period}</span><progress max={max} value={value} aria-label={period} /><strong>{format(value)}</strong></li>)}</ul>:<PageState message="No data available." />}</section>
}
function Overview({data,entities}) {
  const active=data.subscriptions.filter(row=>row.status==='Active')
  const mrr=active.reduce((total,row)=>total+monthlyRate(row,record(data.plans,row.planId)),0)
  const outstanding=data.invoices.filter(row=>['Pending','Overdue','Failed'].includes(row.status)).reduce((total,row)=>total+row.amount,0)
  const months=[...new Set(data.usage.map(row=>row.month))].sort()
  const revenue=months.map(month=>[month,data.payments.filter(payment=>payment.status==='Paid'&&payment.paidAt?.startsWith(month)).reduce((total,payment)=>total+payment.amount,0)])
  const usage=months.map(month=>[month,data.usage.filter(row=>row.month===month).reduce((total,row)=>total+row.ar+row.ap,0)])
  const distribution=subscriptions.map(status=>[status,data.subscriptions.filter(row=>row.status===status).length])
  const metrics=[['Active subscriptions',active.length],...distribution.slice(0,4).filter(([name])=>name!=='Active'),['Billing accounts',data.accounts.length],['Monthly recurring revenue',money(mrr)],['Outstanding payments',money(outstanding)],['Invoice usage this month',usage.find(([month])=>month===billingMonth)?.[1] ?? 0]]
  return <>
    <dl className="phase-tenant-kpis billing-kpis">{metrics.map(([title,value])=><div className="panel" key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>
    <div className="billing-overview-grid"><Trend title="Subscription status distribution" points={distribution} /><Trend title="Recorded payment trend" points={revenue} format={money} /><Trend title="Invoice usage trend" points={usage} /></div>
    <section className="panel billing-panel"><h2>Subscriptions requiring attention</h2><Table title="Subscriptions requiring attention" rows={data.subscriptions.filter(row=>['Past Due','Expired','Suspended'].includes(row.status))} columns={[...columnsFor('subscriptions',data,entities),col('actions','Actions',row=>relatedLink('subscriptions',row.id,'View details'))]} /></section>
    <section className="panel billing-panel"><h2>Recent billing activity</h2><Audit rows={data.audit.slice(0,6)} /></section>
  </>
}
function Audit({rows}) {
  return <Table title="Billing audit timeline" rows={rows} columns={[col('at','Timestamp'),col('action','Action'),col('actor','Actor'),col('reason','Reason'),col('before','Previous status'),col('after','Result'),col('changes','Changes',row=>row.priorPlan!==row.plan?[row.priorPlan,row.plan].filter(Boolean).join(' to '):row.priorRenewal!==row.renewal?[row.priorRenewal,row.renewal].filter(Boolean).join(' to '):dash)]} />
}
function PlanDetails({plan}) {
  if(!plan) return <PageState message="No plan assigned." />
  return <>
    <Facts items={[[ 'Plan',plan.name],['Plan code',plan.code],['Billing cycle',plan.cycle],['Price',money(plan.price,plan.currency)],['Support tier',plan.support],['Status',<Status value={plan.status} />],...limits.map(([key,title])=>[title,plan[key]]),['Restrictions',plan.restrictions]]} />
    <div className="billing-entitlements">{features.map(feature=><Status key={feature} value={feature+' ? '+(plan.features.includes(feature)?'Enabled':'Disabled')} />)}</div>
  </>
}
function Details({kind,row,data,entities,params,setParams,open,can}) {
  const account=accountOf(kind,row,data)
  const subscription=kind==='subscriptions'?row:kind==='accounts'?(data.subscriptions.find(item=>item.accountId===row.id&&!['Cancelled','Expired'].includes(item.status)) ?? data.subscriptions.find(item=>item.accountId===row.id)):record(data.subscriptions,row.subscriptionId)
  const plan=record(data.plans,subscription?.planId)
  const tabs=['accounts','subscriptions'].includes(kind)?summaryTabs:kind==='plans'?['Plan & Entitlements','Audit Timeline']:kind==='invoices'?['Billing Invoice','Payment Details']:kind==='payments'?['Payment Details',...(row.receipt?['Receipt']:[])]:['Usage History','Plan & Entitlements']
  const tab=tabs.includes(params.get('tab'))?params.get('tab'):tabs[0]
  const choose=(value)=>{const next=new URLSearchParams(params);next.set('tab',value);setParams(next)}
  const accountFacts=account&&<Facts items={[[ 'Billing account',account.name],['Billing account ID',account.id],['Tenant / group',label(record(entities,account.tenantId))],['Subscription payer',account.payerName],['Payer reference',account.payerRef],['Billing model',account.model],['Agreement',account.agreement],['Billing status',<Status value={account.status} />]]} />
  const subscriptionFacts=subscription?<Facts items={[[ 'Subscription',relatedLink('subscriptions',subscription.id)],['Current plan',plan?.name],['Agreed rate',subscription.rate==null?undefined:money(subscription.rate)],['Billing cycle',subscription.cycle ?? plan?.cycle],['Start date',subscription.start],['Renewal date',subscription.renewal],['Status',<Status value={subscription.status} />]]} />:<PageState message="No subscription assigned." />
  const scopeRows=(name)=>data[name].filter(item=>kind==='subscriptions'?item.subscriptionId===row.id:kind==='accounts'?item.accountId===row.id:item.invoiceId===row.id)
  const actions=kind==='plans'?['Edit plan',row.status==='Active'?'Deactivate plan':'Activate plan']:kind==='accounts'?['Edit billing account']:kind==='subscriptions'?subscriptionActions(row):[]
  const actionsForUser=actions.filter(action=>can(['Extend trial','Renew subscription'].includes(action)?'billing:adjust':'billing:update'))
  function content() {
    if(tab==='Overview') return <>{accountFacts}{subscriptionFacts}</>
    if(tab==='Subscription Details') return subscriptionFacts
    if(tab==='Billing Account') return accountFacts
    if(tab==='Linked Tenants / Legal Entities') return <Table title="Linked legal entities" rows={(account?.entityIds ?? []).flatMap(id=>{const entity=record(entities,id);return entity?[entity]:[]})} columns={[
      col('name','Legal entity',entity=><Link to={'/super-admin/tenants/'+encodeURIComponent(entity.id)}>{label(entity)}</Link>),col('id','Tenant ID'),col('legalEntityId','Legal entity ID'),col('type','Entity type'),
    ]} />
    if(tab==='Plan & Entitlements') return <PlanDetails plan={kind==='plans'?row:kind==='usage'?record(data.plans,data.subscriptions.find(item=>item.accountId===row.accountId&&!['Cancelled','Expired'].includes(item.status))?.planId):plan} />
    if(tab==='Usage History') return <>{kind==='usage' && <Facts items={[[ 'Selected usage period',params.get('period') ?? billingMonth],['Total invoices',row.totals.invoices],['AR invoices',row.ar],['AP invoices',row.ap],['Account invoice usage / limit',usagePair(row,'invoices')],['Account API quota remaining',remaining(row,'api')],['Account storage remaining (GB)',remaining(row,'storage')],['Account users / limit',usagePair(row,'users')],['Covered legal entities / limit',usagePair(row,'entities')]]} />}<Table title="Usage history" rows={data.usage.filter(item=>kind==='usage'?item.entityId===row.entityId:account?.entityIds.includes(item.entityId)).map(item=>({...item,id:item.entityId+'-'+item.month}))} columns={[
      col('entity','Legal entity',item=>label(record(entities,item.entityId))),col('month','Month'),col('total','Total invoices',item=>item.ar+item.ap),col('ar','AR'),col('ap','AP'),col('api','API requests'),col('storage','Storage (GB)'),col('users','Active users'),
    ]} /></>
    if(tab==='Billing Invoices') return <Table title="Billing invoices" rows={scopeRows('invoices')} columns={[...columnsFor('invoices',data,entities),col('actions','Actions',item=>relatedLink('invoices',item.id,'View invoice'))]} />
    if(tab==='Payment History'||(tab==='Payment Details'&&kind==='invoices')) return <Table title="Payment history" rows={scopeRows('payments')} columns={[...columnsFor('payments',data,entities),col('actions','Actions',item=>relatedLink('payments',item.id,'View payment'))]} />
    if(tab==='Audit Timeline') return <Audit rows={data.audit.filter(item=>item.recordId===row.id||(kind==='accounts'&&item.accountId===row.id))} />
    if(tab==='Billing Invoice') return <>
      <Facts items={[[ 'Billing invoice',row.number],['Legal invoice issuer',row.issuer],['Issuer reference',row.issuerId],['Billing account',relatedLink('accounts',account?.id,account?.name)],['Subscription payer at issue',row.payerName],['Payer reference at issue',row.payerRef],['Subscription',relatedLink('subscriptions',row.subscriptionId)],['Invoice date',row.issued],['Due date',row.due],['Amount',money(row.amount,row.currency)],['Payment status',<Status value={row.status} />]]} />
      {scopeRows('payments').filter(item=>item.receipt&&item.status==='Paid').map(item=><Link key={item.id} to={billingUrl('billing-payments',item.id)+'?tab=Receipt'}>View receipt {item.receipt}</Link>)}
    </>
    return <Facts items={[[ 'Payment reference',row.id],...(tab==='Receipt'?[['Receipt reference',row.receipt],['Legal invoice issuer',record(data.invoices,row.invoiceId)?.issuer]]:[]),['Related invoice',relatedLink('invoices',row.invoiceId,record(data.invoices,row.invoiceId)?.number)],['Billing account',relatedLink('accounts',account?.id,account?.name)],['Subscription payer',account?.payerName],['Subscription',relatedLink('subscriptions',row.subscriptionId)],['Payment date',row.paidAt],['Amount',money(row.amount,row.currency)],['Method',row.method],['Transaction reference',row.transaction],['Status',<Status value={row.status} />]]} />
  }
  return <>
    <section className="panel billing-panel"><div className="phase-tenant-toolbar"><Status value={row.status} /><div className="tenant-actions">
      {actionsForUser.map(action=><button type="button" className="tenant-secondary" key={action} onClick={()=>open(action,row)}>{action}</button>)}
      {(tab==='Billing Invoice'||(tab==='Receipt'&&row.receipt))&&<button type="button" className="tenant-secondary" onClick={()=>window.print()}>Print / Save as PDF</button>}
    </div></div></section>
    <section className="panel tenant-record-body billing-print">
      <nav className="tenant-detail-tabs billing-tabs" aria-label="Billing details sections">{tabs.map(name=><button key={name} type="button" aria-pressed={name===tab} onClick={()=>choose(name)}>{name}</button>)}</nav>
      <div className="tenant-record-content billing-detail-content"><h2>{tab}</h2>{(tab==='Billing Invoice'||tab==='Receipt') && <p className="billing-preview">Development preview ? Sample document</p>}{content()}</div>
    </section>
  </>
}
