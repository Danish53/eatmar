import { previewFixtures } from '../app/previewMode.js'
import { useEffect, useState } from 'react'
import { ArrowLeft, Eye, Plus, Search } from 'lucide-react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { platformDefaults } from '../features/users/platformSettingsModel.js'
import { usePlatformPolicy } from '../features/users/platformPolicy.js'
import PlanEntitlements from '../features/billing/PlanEntitlements.jsx'
import { recordDemoChange } from '../features/users/demoAudit.js'
import AuditTable from '../features/users/AuditTable.jsx'
import { normalizeAudit } from '../features/users/auditModel.js'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { readCommercial, saveCommercial } from '../features/billing/commercialPreview.js'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { TenantStatusConfirm, TenantStatusControl } from '../features/tenants/TenantStatusControl.jsx'
import FreeQuotaCard from '../features/billing/FreeQuotaCard.jsx'
import CommercialDialog from '../features/billing/CommercialDialog.jsx'
import { accountName, accountOverage, allowedBilling, billingModules, billingTabs, billingUrl, features, freeQuota, label, limits, money, monthlyRate, record, subscriptionActions, subscriptionTargets, subscriptions, updateCommercial, usageRows } from '../features/billing/commercialModel.js'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { readManagedAccount } from '../features/users/api.js'
import '../styles/tenants.css'
import '../styles/tenantDirectory.css'
import '../styles/billingCommercial.css'

const dash='—'
const summaryTabs=['Overview','Subscription Details','Billing Account','Linked Tenants','Plan & Entitlements','Usage History','Billing Invoices','Payment History']
const routeByKind = {
  plans:'billing-plans', subscriptions:'billing-subscriptions', usage:'billing-usage', invoices:'billing-invoices', payments:'billing-payments',
}
const statuses={plans:['Active','Inactive'],subscriptions,invoices:['Paid','Overdue','Draft'],payments:['Paid','Failed'],usage:['Within limits','Near limit','Over limit','No plan limits']}

function Status({ value }) {
  return <TenantPill value={value ?? 'Unavailable'} />
}
function Facts({ items }) {
  return <dl className="tenant-facts billing-facts">{items.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value===undefined || value===null || value===''?dash:value}</dd></div>)}</dl>
}
const col=(id,label,render)=>({id,label,render:render ?? (row=>row[id] ?? dash)})
function Table({ title,rows,columns }) {
  return <DataTable className="tenant-table billing-table" label={title} rows={rows} columns={columns} emptyMessage="No records yet" />
}
const accountOf=(row,data)=>record(data.accounts,row.accountId)
function relatedLink(kind,id,labelIfMissing=dash) {
  return id ? <Link to={billingUrl(routeByKind[kind],id)}>{labelIfMissing===dash?id:labelIfMissing}</Link> : labelIfMissing
}
function columnsFor(kind,data,entities,selectStatus) {
  const state=col('status','Status',row=><Status value={row.status} />)
  const price=col('amount','Amount',row=>money(row.amount,row.currency))
  const account=col('account','Billing account',row=>accountName(data,row.accountId))
  const tenant=col('tenant','Tenant',row=>label(record(entities,row.tenantId ?? accountOf(row,data)?.tenantId)))
  return {
    plans:[col('name','Plan name'),col('code','Code'),col('cycle','Billing cycle'),col('price','Price',row=><span className="billing-plan-price">{money(row.price,row.currency,{minimumFractionDigits:0})}</span>),...limits.map(([key,title])=>col(key,title)),col('support','Support tier'),state],
    subscriptions:[col('id','Subscription'),tenant,col('plan','Plan',row=>label(record(data.plans,row.planId))),col('status','Status',row=> <>{selectStatus ? <TenantStatusControl row={{...row,name:label(record(entities,accountOf(row,data)?.tenantId))}} targets={subscriptionTargets(row.status)} select={(next)=>selectStatus(row,next)} /> : <Status value={row.status} />}
      {accountOverage(data,accountOf(row,data),record(data.plans,row.planId),billingMonth)?.excess>0 && <Status value="Over limit" />}</>),col('cycle','Billing cycle'),col('price','Price',row=>money(row.rate)),col('renewal','Next billing date')],
    usage:[col('tenant','Tenant'),col('total','Usage volume',row=>countFormat.format(row.totals.invoices)),col('ar','Sent documents'),col('ap','Received documents'),col('free','Free used / 100',row=>row.free?.used!=null?row.free.used+' / '+row.free.limit:'Not available'),col('freeRemaining','Free remaining',row=>row.free?.remaining ?? dash),col('volume','Volume / period limit',row=><>{usagePair(row,'invoices')}{row.groupVolume != null && <small>Group limit applies to the billing account ({countFormat.format(row.groupVolume)}/{countFormat.format(row.caps.invoices)})</small>}</>),col('api','API calls / period limit',row=>usagePair(row,'api')),col('storage','Storage / limit',row=>usagePair(row,'storage')),col('reset','Reset date',row=>row.free?.reset ?? '—'),col('seats','Seats',row=>usagePair(row,'users')),state],
    invoices:[col('number','Invoice'),tenant,account,col('subscriptionId','Subscription'),price,state,col('due','Due date')],
    payments:[col('id','Payment'),col('invoice','Invoice',row=>record(data.invoices,row.invoiceId)?.number ?? dash),tenant,col('paidAt','Payment date'),price,col('method','Method',row=>row.method ?? dash),col('status','Status',row=><><Status value={row.status} />{row.status==='Failed'&&<p>{row.reason ?? 'Reason unavailable'}</p>}</>)],
  }[kind]
}
const measure=(row,key)=>row.totals[key]
const countFormat = new Intl.NumberFormat('en-AE')
const usagePair=(row,key)=>row.totals[key]==null?dash:countFormat.format(measure(row,key))+' / '+(Number.isFinite(row.caps[key])?countFormat.format(row.caps[key]):dash)
const dateFor=(row)=>row.issued ?? row.paidAt ?? row.start ?? row.month

export default function BillingCommercialPage({ module }) {
  const local=useLocalTenants()
  const { recordId }=useParams()
  const [params,setParams]=useSearchParams()
  const [data,setData]=useState(readCommercial)
  const { billing: { graceDays } } = usePlatformPolicy()
  useEffect(() => { setData(readCommercial()) }, [graceDays])
  const [dialog,setDialog]=useState(null)
  const [notice,setNotice]=useState('')
  const preview=isTenantPreview()
  const account=readManagedAccount()
  const can=(permission)=>allowedBilling(account,preview,permission)
  const demo=preview&&previewFixtures
  const tabs=billingTabs[module] ?? []
  const kind=tabs.find(([key])=>key===params.get('section'))?.[0] ?? tabs[0]?.[0]
  const title=billingModules.find(([key])=>key===module)?.[1]
  const entities=local.filter(row=>row.legalEntityId&&row.status!=='Archived')
  const yearly=params.get('interval')==='year'
  const period=params.get('period') ?? (yearly?billingMonth.slice(0,4):billingMonth)
  const listUrl=billingUrl(routeByKind[kind] ?? module, undefined, kind==='usage' ? {interval:yearly?'year':'month',period} : undefined)
  const usage=usageRows(data,entities,period,yearly)
  const allRows=kind==='usage'?usage:data[kind] ?? []
  const selected=record(allRows,recordId)
  const createAction=kind==='plans' ? 'Create plan' : undefined
  const open=(action,row)=>setDialog({action,row})
  const selectStatus=(row,initialStatus)=>setDialog({action:'Confirm Status Change',row,initialStatus})
  function save(action,id,input) {
    const permission=['Extend trial','Renew subscription'].includes(action)?'billing:adjust':'billing:update'
    if (!demo || !can(permission)) throw new Error('Billing updates require the authorized preview workspace.')
    const next=updateCommercial(readCommercial(),action,id,input,entities)
    saveCommercial(next)
    const entry = next.audit[0]
    if (entry && ['Change plan','Update subscription'].includes(action)) {
      const billingAccount = record(next.accounts,entry.accountId)
      recordDemoChange({...entry,tenantId:billingAccount?.tenantId},'Subscription & Billing',label(record(entities,billingAccount?.tenantId)))
    }
    setData(next);setDialog(null);setNotice('Billing change recorded in this browser.')
  }
  if(!can('billing:view')) return <PageState type="error" message="Your permissions do not include billing." />
  if(!demo) return <div className="tenants-view"><PageHeader title={title} /><PageState message="Billing data connection unavailable." /></div>
  const legacyInvoice = kind==='invoices' && ({'DEMO-BI-01':'DEMO-BILL-001','DEMO-BI-02':'DEMO-BILL-002'})[recordId]
  if(legacyInvoice) return <Navigate to={billingUrl('billing-invoices',legacyInvoice,Object.fromEntries(params))} replace />
  if(recordId&&!selected) return <div className="tenants-view"><Link className="tenant-back" to={billingUrl(module)}><ArrowLeft size={15} /> Back to {title}</Link><PageState type="error" message="Billing record unavailable for the selected period." /></div>
  const shared={data,entities,usage,params,setParams,open,can,selectStatus}
  return <div className="tenants-view tenant-directory super-tenants billing-workspace">
    {selected&&<Link className="tenant-back" to={listUrl}><ArrowLeft size={15} aria-hidden="true" /> Back to {title}</Link>}
    <PageHeader title={selected ? selected.name ?? selected.number ?? selected.tenant ?? selected.id : title}
      actions={kind && !selected&&createAction&&can('billing:update')&&<button type="button" className="tenant-primary" onClick={()=>open(createAction)}><Plus size={15} />{createAction}</button>} />
    {!selected && tabs.length>0 && <BillingTabs label={title} tabs={tabs} active={kind} choose={section=>setParams({ section })} />}
    {notice&&<p className="company-success" role="status">{notice}</p>}
    {!kind ? <Overview {...shared} /> : selected ? <Details {...shared} kind={kind} row={selected} /> :
      <Directory {...shared} {...{kind,title,module,allRows,yearly,period}} />}
    {dialog?.action==='Confirm Status Change' ? <TenantStatusConfirm title="Confirm Status Change" preview
      row={{...dialog.row, id:record(data.accounts,dialog.row.accountId)?.tenantId ?? dialog.row.id, name:label(record(entities,record(data.accounts,dialog.row.accountId)?.tenantId))}} targets={subscriptionTargets(dialog.row.status)} initialStatus={dialog.initialStatus}
      close={()=>setDialog(null)} commit={(status,reason)=>save('Update subscription',dialog.row.id,{updateAction:status==='Suspended'?'Suspend subscription':'Cancel subscription',reason})} /> : dialog&&<CommercialDialog key={dialog.action+dialog.row?.id} {...dialog} data={data} entities={entities} close={()=>setDialog(null)} save={save} />}
  </div>
}

function Directory({ kind,title,allRows,data,entities,yearly,period,params,setParams,can,selectStatus }) {
  const { billing } = usePlatformPolicy()
  const q=(params.get('q') ?? '').trim().toLowerCase()
  const status=params.get('status') ?? '', tenant=params.get('tenant') ?? ''
  const from=params.get('from') ?? '', to=params.get('to') ?? ''
  const invalid=Boolean(from&&to&&from>to)
  const columns=columnsFor(kind,data,entities,can('billing:update') ? selectStatus : undefined)
  const results=allRows.filter(row=>{
    const account=accountOf(row,data)
    const date=dateFor(row)
    const matchesTenant=!tenant||(kind==='usage'?row.entityId===tenant:row.entityId===tenant||account?.tenantId===tenant||account?.entityIds.includes(tenant))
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
    <div className="tenant-filters phase-tenant-filters billing-filter-row">
      <label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search billing records" value={params.get('q')??''} onChange={event=>filter('q',event.target.value)} placeholder="Search by reference or name" /></label>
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
      <button type="button" className="tenant-secondary" onClick={()=>setParams({ section: kind })}>Clear filters</button>
    </div>
    {invalid&&<p role="alert" className="form-error">Choose a start date on or before the end date.</p>}
    {kind==='plans'&&<p className="tenant-muted billing-usage-hint">{billing.usageAllowance}. The plan limit applies after the free allowance. {platformDefaults.billing.overLimit}.</p>}
    {kind==='usage'&&<p className="tenant-muted billing-usage-hint">{billing.usageAllowance} · {billing.usageReset}. Group volume limits apply to the billing account. {platformDefaults.billing.overLimit}.</p>}
    <Table title={title} rows={results.slice((page-1)*10,page*10)} columns={[...columns,col('actions','Actions',row=><Link className="tenant-row-action" to={billingUrl(routeByKind[kind],row.id,{section:kind,...(kind==='usage'?{interval:yearly?'year':'month',period}:{})})} aria-label={'View details for '+(row.name ?? row.number ?? row.id)} title="View details"><Eye size={15} /></Link>)]} />
    {kind==='plans' && <PlanEntitlements />}
    <footer className="tenant-pagination"><span>{results.length} records · Page {page} of {pages}</span><div><button type="button" disabled={page<=1} onClick={()=>filter('page',page-1)}>Previous</button><button type="button" disabled={page>=pages} onClick={()=>filter('page',page+1)}>Next</button></div></footer>
  </section>
}

function Overview({data,entities}) {
  const active=data.subscriptions.filter(row=>row.status==='Active')
  const overdue=data.invoices.filter(row=>row.status==='Overdue')
  const current=usageRows(data,entities,billingMonth,false)
  const metrics=[
    ['Active subscriptions',active.length, data.subscriptions.filter(row => row.status === 'Past due').length],
    ['MRR (Active subscriptions only)',money(active.reduce((total,row)=>total+monthlyRate(row,record(data.plans,row.planId)),0))],
    ['Outstanding balance',money(overdue.reduce((total,row)=>total+row.amount,0))],
    ['Usage volume this month (sent + received)',current.reduce((total,row)=>total+row.totals.invoices,0)],
  ]
  const recent=[...data.invoices].sort((a,b)=>String(b.issued).localeCompare(String(a.issued))).slice(0,5)
  return <>
    <dl className="phase-tenant-kpis four-column-kpis billing-kpis">{metrics.map(([title,value,pastDue])=><div className="panel" key={title}><dt>{title}</dt><dd>{value}</dd>{Boolean(pastDue) && <small className="tenant-muted">{pastDue} past due</small>}</div>)}</dl>
    <section className="panel tenant-record-content billing-panel"><h2>Recent billing invoices</h2><Table title="Recent billing invoices" rows={recent} columns={[
      col('number','Invoice'),col('tenant','Tenant',row=>label(record(entities,record(data.accounts,row.accountId)?.tenantId))),
      col('amount','Amount',row=>money(row.amount,row.currency)),col('status','Status',row=><Status value={row.status} />),col('due','Due date'),col('actions','Actions',row=><Link className="tenant-row-action" to={billingUrl('billing-invoices',row.id)} title="View" aria-label="View"><Eye size={15} aria-hidden="true" /></Link>),
    ]} /></section>
  </>
}
function BillingTabs({ label, tabs, active, choose }) {
  return <>
    <nav className="tenant-detail-tabs super-tenant-tabs billing-tabs" aria-label={label}>{tabs.map(([key,name])=><button key={key} type="button" aria-current={key===active?'page':undefined} onClick={()=>choose(key)}>{name}</button>)}</nav>
    <label className="super-tenant-mobile-tabs">{label}<select value={active} onChange={event=>choose(event.target.value)}>{tabs.map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
  </>
}
function Audit({ rows, tenantId, tenant }) {
  const events = rows.map(row => normalizeAudit({ ...row, tenantId }, 'Subscription & Billing', tenant)).filter(Boolean)
  return <AuditTable label="Subscription audit timeline" rows={events} paginate />
}
function PlanDetails({plan}) {
  if(!plan) return <PageState message="No plan assigned." />
  return <>
    <Facts items={[[ 'Plan',plan.name],['Plan code',plan.code],['Billing cycle',plan.cycle],['Price',money(plan.price,plan.currency,{minimumFractionDigits:0})],['Support tier',plan.support],['Overage per document', plan.overageRate == null ? undefined : money(plan.overageRate, plan.currency)],['Status',<Status value={plan.status} />],...limits.map(([key,title])=>[title,plan[key]]),['Free quota','100 / year / TIN'], ['Restrictions',plan.restrictions]]} />
    <p className="tenant-muted">Free Allowance 100 / year per TIN. The plan limit applies after the free allowance. Sending stops at limit, receiving never stops.</p>
    <p>Includes 100 free services per year per TIN (sent + received). Then the plan limit applies.</p>
    <div className="billing-entitlements" aria-label="Included features">{features.filter(feature=>plan.features?.includes(feature)).map(feature=><Status key={feature} value={feature} />)}</div>
  </>
}
function Details({kind,row,data,entities,params,setParams,open,can,selectStatus}) {
  const { billing } = usePlatformPolicy()
  const account=accountOf(row,data)
  const subscription=kind==='subscriptions'?row:record(data.subscriptions,row.subscriptionId)
  const plan=record(data.plans,subscription?.planId)
  const tabs=kind==='subscriptions'?summaryTabs:kind==='plans'?['Overview','Features & limits','Audit Timeline']:kind==='invoices'?['Billing Invoice','Payment Details']:kind==='payments'?['Payment Details',...(row.receipt?['Receipt']:[])]:['Usage History','Plan & Entitlements']
  const requestedTab = kind==='subscriptions' && params.get('tab')==='Audit Timeline' ? 'Subscription Details' : params.get('tab')
  const tab=tabs.includes(requestedTab)?requestedTab:tabs[0]
  const choose=(value)=>{const next=new URLSearchParams(params);next.set('tab',value);setParams(next)}
  const accountUsage = accountOverage(data,account,plan,billingMonth)
  const accountFacts=account&&<Facts items={[[ 'Billing account',account.name],['Billing account ID',account.id],['Tenant / group',label(record(entities,account.tenantId))],['Subscription payer',account.payerName],['Payer reference',account.payerRef],['Billing model',account.model],['Agreement',account.agreement],['Agreement date',account.signedAt],['Billing status',<Status value={account.status} />]]} />
  const subscriptionFacts=subscription?<Facts items={[[ 'Subscription',relatedLink('subscriptions',subscription.id)],['Current plan',plan?.name],['Agreed rate',subscription.rate==null?undefined:money(subscription.rate)],['Billing cycle',subscription.cycle ?? plan?.cycle],['Start date',subscription.start],['Next billing date',subscription.renewal],['Scheduled plan',record(data.plans,subscription.pendingPlan?.id)?.name],['Plan change effective',subscription.pendingPlan?.effective],['Status',<Status value={subscription.status} />]]} />:<PageState message="No subscription assigned." />
  const scopeRows=(name)=>data[name].filter(item=>kind==='subscriptions'?item.subscriptionId===row.id:item.invoiceId===row.id)
  const actions=kind==='plans'?(row.status==='Active'?(data.subscriptions.some(item=>(item.planId===row.id||item.pendingPlan?.id===row.id)&&item.status!=='Cancelled')?[]:['Deactivate plan']):['Activate plan']):kind==='subscriptions'?subscriptionActions(row):[]
  const actionsForUser=actions.filter(action=>can(['Extend trial','Renew subscription'].includes(action)?'billing:adjust':'billing:update'))
  function content() {
    if(tab==='Overview') return kind==='plans'?<PlanDetails plan={row} />:<>{accountFacts}{subscriptionFacts}</>
    if(tab==='Features & limits') return <PlanDetails plan={row} />
    if(tab==='Subscription Details') {
      const entries = data.audit.filter(item=>item.recordId===row.id)
      return <>{subscriptionFacts}{accountUsage && <Facts items={[[ 'Billing account usage', accountUsage.total + ' / ' + accountUsage.limit ], ['Usage status',<Status value={accountUsage.excess ? 'Over limit' : 'Within limits'} />], ['Sending', accountUsage.excess ? 'Blocked. Receiving continues.' : undefined]]} />}
        {entries.some(item=>item.before!==item.after || item.priorPlan!==item.plan || item.priorRenewal!==item.renewal) && <><h3>Audit Timeline</h3><Audit rows={entries} tenantId={account?.tenantId} tenant={label(record(entities,account?.tenantId))} /></>}</>
    }
    if(tab==='Billing Account') return <>{accountFacts}{kind==='subscriptions' && account?.model==='Group Billing' && <Facts items={[[ 'Group invoice total this month',usageRows(data,entities,billingMonth,false).filter(item=>item.accountId===account.id).reduce((sum,item)=>sum+item.totals.invoices,0)]]} />}</>
    if(tab==='Linked Tenants') return <Table title="Linked legal entities" rows={(account?.entityIds ?? []).flatMap(id=>{const entity=record(entities,id);return entity?[entity]:[]})} columns={[
      col('name','Legal entity',entity=><Link to={'/super-admin/tenants/'+encodeURIComponent(entity.id)}>{label(entity)}</Link>),col('id','Tenant ID'),col('legalEntityId','Legal entity ID'),col('type','Entity type'),
    ]} />
    if(tab==='Plan & Entitlements') return <><PlanEntitlements />{kind==='subscriptions' && (account?.entityIds ?? []).map(id=><FreeQuotaCard key={id} tenant={label(record(entities,id))} quota={freeQuota(data,id)} missingText={record(entities,id)?.tin ? undefined : 'No TIN verified — free quota not available'} />)}<PlanDetails plan={kind==='plans'?row:kind==='usage'?record(data.plans,data.subscriptions.find(item=>item.accountId===row.accountId&&item.status!=='Cancelled')?.planId):plan} /></>
    if(tab==='Usage History') return <>{kind==='usage' && <><FreeQuotaCard quota={row.free} />{row.caps.invoices>=0 && row.totals.invoices>=row.caps.invoices && <p className="status-warning">Monthly limit reached — upgrade plan or wait for reset. Receiving continues.</p>}<Facts items={[[ 'Selected usage period',params.get('period') ?? billingMonth],['Total invoices',row.totals.invoices],['AR invoices',row.ar],['AP invoices',row.ap],['Tenant invoice usage / limit',usagePair(row,'invoices')],['Tenant API calls / limit',usagePair(row,'api')],['Tenant storage / limit (GB)',usagePair(row,'storage')],['Users / limit',usagePair(row,'users')],['Covered legal entities / limit',usagePair(row,'entities')]]} /></>}<Table title="Usage history" rows={data.usage.filter(item=>kind==='usage'?item.entityId===row.entityId:account?.entityIds.includes(item.entityId)).map(item=>({...item,id:item.entityId+'-'+item.month}))} columns={[
      col('entity','Legal entity',item=>label(record(entities,item.entityId))),col('month','Month'),col('total','Total invoices',item=>item.ar+item.ap),col('ar','AR'),col('ap','AP'),col('api','API requests'),col('storage','Storage (GB)'),col('users','Seats',item=>data.seats?.[item.entityId] ?? dash),
    ]} /></>
    if(tab==='Billing Invoices') return <Table title="Billing invoices" rows={scopeRows('invoices')} columns={[...columnsFor('invoices',data,entities),col('actions','Actions',item=>relatedLink('invoices',item.id,'View invoice'))]} />
    if(tab==='Payment History'||(tab==='Payment Details'&&kind==='invoices')) return scopeRows('payments').length ? <Table title="Payment history" rows={scopeRows('payments')} columns={[...columnsFor('payments',data,entities),col('actions','Actions',item=>relatedLink('payments',item.id,'View payment'))]} /> : <PageState message={kind==='invoices' && row.status==='Overdue' ? 'No payment recorded yet. Past due.' : 'No payment recorded yet'} />
    if(tab==='Audit Timeline') return <Audit rows={data.audit.filter(item=>item.recordId===row.id)} />
    if(tab==='Billing Invoice') return <>
      <Facts items={[[ 'Billing invoice',row.number],['Legal invoice issuer',row.issuer],['Issuer reference',row.issuerId],['Billing account',row.subscriptionId ? <Link to={billingUrl('billing-subscriptions',row.subscriptionId,{tab:'Billing Account'})}>{account?.name ?? row.accountId}</Link> : account?.name],['Subscription payer at issue',row.payerName],['Payer reference at issue',row.payerRef],['Subscription',relatedLink('subscriptions',row.subscriptionId)],['Invoice date',row.issued],['Due date',row.due],['Amount',money(row.amount,row.currency)],['Payment status',<Status value={row.status} />]]} />
      <Table title="Invoice line items" rows={[[ 'Plan charge',row.planCharge],...(row.overageDocuments ? [['Overage · '+row.overageDocuments+' documents × '+money(row.overageRate,row.currency),row.overUsageCharge],['VAT (5%)',row.vatAmount]] : []),['Total',row.amount]].map(([name,amount])=>({ id:name,name,amount }))} columns={[col('name','Item'),col('amount','Amount',item=>item.amount==null?(item.name.startsWith('Overage')?'Overage rate unavailable':'Unavailable until priced'):money(item.amount,row.currency))]} />
      {scopeRows('payments').filter(item=>item.receipt&&item.status==='Paid').map(item=><Link key={item.id} to={billingUrl('billing-payments',item.id,{tab:'Receipt'})}>View receipt {item.receipt}</Link>)}
    </>
    return <Facts items={[[ 'Payment reference',row.id],...(tab==='Receipt'?[['Receipt reference',row.receipt],['Legal invoice issuer',record(data.invoices,row.invoiceId)?.issuer]]:[]),['Related invoice',relatedLink('invoices',row.invoiceId,record(data.invoices,row.invoiceId)?.number)],['Billing account',row.subscriptionId ? <Link to={billingUrl('billing-subscriptions',row.subscriptionId,{tab:'Billing Account'})}>{account?.name ?? row.accountId}</Link> : account?.name],['Subscription payer',account?.payerName],['Subscription',relatedLink('subscriptions',row.subscriptionId)],['Payment date',row.paidAt],['Amount',money(row.amount,row.currency)],['Method',row.method],...(row.status==='Failed'?[['Failure reason',row.reason ?? 'Unavailable']]:[]),['Transaction reference',row.transaction],['Status',<Status value={row.status} />]]} />
  }
  return <>
    {kind==='subscriptions' && accountUsage?.excess>0 && <p className="status-warning">Over limit. Sending stops at limit, receiving never stops.</p>}
    {kind==='subscriptions' && ['Past due','Suspended','Cancelled'].includes(row.status) && <p className="status-warning">{row.status==='Past due'?billing.graceDays ? 'Payment overdue. Sending continues during the ' + billing.graceDays + '-day grace period. Receiving continues.' : 'Payment overdue. Sending is unavailable. Receiving continues.':row.status==='Suspended'?'Sending is suspended. Receiving continues.':'Prior invoices remain available for read-only access. Sending is unavailable.'}</p>}
    <section className="panel tenant-record-content billing-panel"><div className="phase-tenant-toolbar"><Status value={row.status} /><div className="tenant-actions">
      {actionsForUser.map(action=><button type="button" className="tenant-secondary" key={action} onClick={()=>action==='Update subscription' ? selectStatus(row) : open(action,row)}>{action}</button>)}
      {(tab==='Billing Invoice'||(tab==='Receipt'&&row.receipt))&&<button type="button" className="tenant-secondary" onClick={()=>window.print()}>Print / Save as PDF</button>}
    </div></div></section>
    <section className="panel tenant-record-body billing-print">
      <BillingTabs label="Billing details sections" tabs={tabs.map(name=>[name,name])} active={tab} choose={choose} />
      <div className="tenant-record-content billing-detail-content"><h2>{tab}</h2>{(tab==='Billing Invoice'||tab==='Receipt') && <p className="billing-preview">Development preview · Sample document</p>}{content()}</div>
    </section>
  </>
}
