import { previewFixtures } from '../app/previewMode.js'
import { useMemo, useState } from 'react'
import { ArrowLeft, Eye } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { readManagedAccount } from '../features/users/api.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { daysUntilExpiry, expiryStatus, getOperationsData, mayRetry, peppolModules, peppolPath, permissions, retryKey } from '../features/peppol/operationsModel.js'
import { fieldNames, recordFields, statusFields } from '../features/peppol/operationsViews.js'
import '../styles/tenants.css'
import '../styles/tenantDirectory.css'
import '../styles/peppolOperations.css'

const retryStorage = 'asp-peppol-preview-retries'
const values = value => typeof value==='number' || typeof value==='string' ? String(value) : ''
const time = value => Date.parse(value) || 0
const date = value => values(value).slice(0,10)
function readRetries() {
  try {
    const stored=JSON.parse(sessionStorage.getItem(retryStorage) ?? '{}')
    return stored && typeof stored==='object' && !Array.isArray(stored) ? stored : {}
  } catch { return {} }
}
function Tag({ value }) {
  const label = values(value) || 'Unavailable'
  const tone = ['Successful','Received','Valid','Eligible','Recorded','Discovered','Active','Healthy'].includes(label) ? 'good' :
    ['Failed','Expired','Invalid','Revoked','Degraded'].includes(label) ? 'bad' :
    ['Pending','Queued in preview','Expiring Soon','Needs Investigation','Warning'].includes(label) ? 'warn' : ''
  return <span className={'peppol-tag '+tone}>{label}</span>
}
function Facts({ row, fields, columns=[] }) {
  return <dl className="tenant-facts peppol-facts">{fields.map(key=><div key={key}>
    <dt>{fieldNames[key] ?? columns.find(([id])=>id===key)?.[1] ?? key}</dt>
    <dd>{statusFields.has(key) ? <Tag value={row[key]} /> : values(row[key]) || 'Unavailable'}</dd>
  </div>)}</dl>
}
function Table({ rows, fields, title, empty, action }) {
  const columns = fields.map(([id,label])=>({id,label,render:row=>statusFields.has(id) ? <Tag value={row[id]} /> : values(row[id]) || '—'}))
  if(action) columns.push({id:'actions',label:'Actions',render:action})
  return <DataTable className="tenant-table peppol-table" label={title} rows={rows} columns={columns} emptyMessage={empty} />
}
const statusLinks = [
  ['Participant discovery','participants'],['SMP lookup','smp-lookups'],['Access Point connection','access-points'],
  ['AS4 transport','as4-messages'],['MDN processing','as4-messages'],['Certificate health','certificates'],['Routing and retry','routing-failures'],
]

export default function PeppolOperationsPage({ module }) {
  const { recordId } = useParams()
  const [params,setParams] = useSearchParams()
  const environment = params.get('environment')==='Production'?'Production':'Sandbox'
  const [retries,setRetries] = useState(readRetries)
  const [dialog,setDialog] = useState(null)
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const tenants = useLocalTenants()
  const account = readManagedAccount()
  const preview = isTenantPreview()
  const demo = preview && previewFixtures
  const can = permission => permissions(account,preview,permission)
  const authorized = demo && can('peppol:retry')
  const canEvidence = Boolean(preview && previewFixtures)
  const dataset = useMemo(()=>getOperationsData(canEvidence?tenants:[],environment,demo),[tenants,environment,canEvidence,demo])
  const [,title,requiredPermission] = peppolModules.find(([id])=>id===module)
  const definition = recordFields[module]
  const canSmp = can('smp:view')
  const overview = module==='peppol-operations'
  function change(key,value) {
    const next = new URLSearchParams(params)
    if(key!=='page') next.delete('page')
    if(value) next.set(key,value)
    else next.delete(key)
    setParams(next,{replace:key==='q'})
  }
  function reset() { setParams({environment,...(params.get('view')==='queue'?{view:'queue'}:{})}) }
  const certificates = dataset.certificates.map(row=>({...row,status:expiryStatus(row),days:daysUntilExpiry(row.expiry)}))
  const failures = dataset.failures.map(row=>({...row,eligibility:retries[retryKey(row)]?'Queued in preview':row.eligible?'Eligible':'Needs Investigation'}))
  const accessPoints = dataset.accessPoints.map(row=>({...row,participants:dataset.participants.filter(item=>item.accessPoint===row.name && item.activation==='Active').length,
    failureCount:dataset.messages.filter(item=>item.accessPoint===row.name && (item.as4==='Failed' || item.mdn==='Failed')).length,
    certificateStatus:certificates.find(item=>item.accessPoint===row.name)?.status ?? 'Unknown'}))
  const records = ({certificates,failures,accessPoints})[definition?.data] ?? dataset[definition?.data] ?? []
  const record = records.find(row=>row.id===recordId)
  const queue = !recordId && module==='routing-failures' && params.get('view')==='queue'
  const list = queue ? records.filter(row=>row.eligible).map(row=>({...row,retryCount:retries[retryKey(row)]?1:0,lastRetry:retries[retryKey(row)]?.at})) : records
  const fields = queue ? [['transaction','Original transaction'],['transport','Original transport ID'],['environment','Environment'],['receiver','Recipient'],['error','Error category'],['retryCount','Retries'],['lastRetry','Last retry'],['nextRetry','Next retry'],['eligibility','Eligibility']] : definition?.columns
  const showEnvironment = <label className="peppol-environment">Environment
    <select value={environment} onChange={event=>setParams({environment:event.target.value})}><option>Sandbox</option><option>Production</option></select>
  </label>
  const openRecord = (target,row,label='View details') => <Link className="tenant-row-action peppol-record-link" to={peppolPath(target,environment,row.id)} aria-label={label+' '+(row.reference ?? row.transport ?? row.id)} title={label}><Eye size={15} aria-hidden="true" /></Link>
  const retryButton = row=>mayRetry(row,retries,authorized) && <button type="button" className="tenant-secondary" onClick={()=>{setError('');setDialog(row)}}>Record preview retry</button>
  function recordRetry(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const reason = String(form.get('reason') ?? '').trim()
    const existing = readRetries()
    if (!mayRetry(dialog,existing,authorized)) { setRetries(existing);setError('A retry is unavailable or already queued for this transaction.');return }
    if (!reason || form.get('confirmed')!=='on') {setError('Enter a reason and confirm the retry.');return}
    const retry = {id:crypto.randomUUID(),at:new Date().toISOString(),actor:'Preview Super Admin',reason,result:'Queued in preview',environment,
      transaction:dialog.transaction,transport:dialog.transport,failureId:dialog.id}
    const next = {...existing,[retryKey(dialog)]:retry}
    try {sessionStorage.setItem(retryStorage,JSON.stringify(next))} catch {setError('The preview retry could not be saved.');return}
    setRetries(next);setDialog(null);setNotice('Retry recorded in this browser.')
  }
  if(!can(requiredPermission)) return <PageState type="error" message="Your permissions do not include this Peppol operations workspace." />
  if(recordId && !record) return <div className="tenants-view"><Link className="tenant-back" to={peppolPath(module,environment)}><ArrowLeft size={15} /> Back to {title}</Link><PageState type="error" message="This record is unavailable in the selected environment." />{showEnvironment}</div>
  return <div className="tenants-view super-tenants peppol-workspace">
    {record && <Link className="tenant-back" to={peppolPath(module,environment)}><ArrowLeft size={15} aria-hidden="true" /> Back to {title}</Link>}
    <PageHeader title={record ? record.reference ?? record.transport ?? record.name ?? record.id : title} actions={showEnvironment} />
    <div className="peppol-context"><Tag value={environment} />{demo&&environment==='Sandbox'&&<span>Demo records included</span>}{!canEvidence&&<span>Operational data connection unavailable</span>}</div>
    {notice && <p role="status" className="company-success">{notice}</p>}
    {overview ? <Overview {...{dataset,certificates,failures,environment,demo,canSmp,can,retries}} /> : record ?
      <Detail {...{module,record,definition,dataset,environment,retries,can}} openRecord={openRecord} retryButton={retryButton} /> :
      <Directory {...{list,definition,params,change,reset,fields,queue,module,title}} action={row=><div className="tenant-actions">{openRecord(module,row)}{queue&&retryButton(row)}</div>}
        switchQueue={view=>setParams({environment,...(view?{view:'queue'}:{})})} />}
    {dialog&&<UserDialog title="Record transport retry" label="Confirm preview retry" showClose close={()=>setDialog(null)} submit={recordRetry} error={error}>
      <Facts row={dialog} fields={['transaction','transport','sender','receiver','environment','error','safeDetails','eligibility']} columns={recordFields['routing-failures'].columns} />
      <label>Retry reason<textarea name="reason" rows={3} required maxLength={500} /></label>
      <label className="peppol-confirm"><input type="checkbox" name="confirmed" required /> Confirm preview retry for this transaction</label>
    </UserDialog>}
  </div>
}

function Directory({ list,definition,params,change,reset,fields,queue,module,title,action,switchQueue }) {
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const from = params.get('from') ?? '', to = params.get('to') ?? ''
  const invalid = Boolean(from && to && from>to)
  const filterFields = definition.filters.map(key=>[key,definition.columns.find(([id])=>id===key)?.[1] ?? fieldNames[key] ?? 'Participant'])
  const results = list.filter(row=>!invalid && (!q || fields.some(([key])=>values(row[key]).toLowerCase().includes(q))) &&
    filterFields.every(([key])=>!params.get(key)||values(row[key])===params.get(key)) &&
    ((!from&&!to)||(date(row.at ?? row.expiry ?? row.checked) && (!from||date(row.at ?? row.expiry ?? row.checked)>=from) && (!to||date(row.at ?? row.expiry ?? row.checked)<=to))))
    .sort((a,b)=>params.get('sort')==='oldest'?time(a.at ?? a.expiry ?? a.checked)-time(b.at ?? b.expiry ?? b.checked):time(b.at ?? b.expiry ?? b.checked)-time(a.at ?? a.expiry ?? a.checked))
  const pages = Math.max(1,Math.ceil(results.length/10))
  const page = Math.min(pages,Math.max(1,Math.floor(Number(params.get('page'))||1)))
  return <section className="panel tenant-list-panel">
    {module==='routing-failures'&&<div className="company-view-switch" role="group" aria-label="Routing views"><button type="button" aria-pressed={!queue} onClick={()=>switchQueue(false)}>Routing failures</button><button type="button" aria-pressed={queue} onClick={()=>switchQueue(true)}>Retry queue</button></div>}
    {module==='certificates'&&list.some(row=>row.status==='Expiring Soon')&&<p className="status-warning peppol-notice">Certificates expiring within 30 days <strong>{list.filter(row=>row.status==='Expiring Soon').length}</strong></p>}
    <div className="tenant-filters peppol-filters">
      <label>Search<input type="search" value={params.get('q')??''} onChange={event=>change('q',event.target.value)} placeholder="Reference, participant or status" /></label>
      {filterFields.map(([key,label])=><label key={key}>{label}<select value={params.get(key)??''} onChange={event=>change(key,event.target.value)}><option value="">All</option>
        {[...new Set(list.map(row=>values(row[key])).filter(Boolean))].sort().map(value=><option key={value}>{value}</option>)}</select></label>)}
      {['smp-lookups','as4-messages','certificates','routing-failures'].includes(module) && <>
        <label>{module==='certificates'?'Expiry from':'From'}<input type="date" value={from} onChange={event=>change('from',event.target.value)} /></label>
        <label>{module==='certificates'?'Expiry to':'To'}<input type="date" value={to} onChange={event=>change('to',event.target.value)} /></label>
        <label>Sort by<select value={params.get('sort')??''} onChange={event=>change('sort',event.target.value)}><option value="">Latest first</option><option value="oldest">Earliest first</option></select></label>
      </>}
      <button type="button" className="tenant-secondary" onClick={reset}>Clear filters</button>
    </div>
    {invalid&&<p className="form-error" role="alert">Choose a start date on or before the end date.</p>}
    <Table rows={results.slice((page-1)*10,page*10)} fields={fields} title={queue?'Retry queue':title} empty={list.length?'No records match these filters.':'No records available for this environment.'} action={action} />
    <footer className="tenant-pagination"><span>{results.length} records · Page {page} of {pages}</span><div><button type="button" disabled={page<=1} onClick={()=>change('page',page-1)}>Previous</button><button type="button" disabled={page>=pages} onClick={()=>change('page',page+1)}>Next</button></div></footer>
  </section>
}

function Detail({ module,record,definition,dataset,environment,retries,can,openRecord,retryButton }) {
  const history = module==='routing-failures' ? [retries[retryKey(record)]].filter(Boolean) : []
  const lookupHistory = dataset.lookups.filter(row => row.series && row.series===record.series).sort((a,b)=>time(b.at)-time(a.at))
  const participants = dataset.participants.filter(row=>row.accessPoint===record.name)
  const messages = dataset.messages.filter(row=>row.accessPoint===record.name)
  return <>
    <section className="panel peppol-panel">
      <Facts row={record} fields={['environment',...(record.tenantId?['tenant','tenantId','entity','legalEntityId']:[])]} columns={[['tenantId','Tenant ID'],['legalEntityId','Legal entity ID'],['environment','Environment']]} />
      {record.demo&&<p className="tenant-muted">Development sample</p>}
      {module==='routing-failures'&&retryButton(record)}
      {module==='as4-messages'&&record.invoiceUrl&&can(record.direction==='AP'?'invoices:view-received':'invoices:view-sent')&&<Link className="tenant-secondary" to={record.invoiceUrl}>View related invoice evidence</Link>}
    </section>
    {definition.sections.map(([name,fields])=><section className="panel peppol-panel" key={name}><h2>{name}</h2>
      {module==='smp-lookups' && name==='Service metadata' && !record.metadata ? <PageState message="No service metadata was recorded for this lookup." /> : <Facts row={record} fields={fields} columns={definition.columns} />}
      {module==='smp-lookups'&&name==='Lookup'&&record.result==='Failed'&&<p className="status-warning">Lookup failed. Participant existence is undetermined.</p>}
    </section>)}
    {module==='smp-lookups'&&<section className="panel peppol-panel"><h2>Lookup history</h2><Table rows={lookupHistory} fields={[[ 'id','Lookup reference'],['at','Timestamp'],['result','Result'],['error','Error category'],['environment','Environment']]} title="Lookup history" empty="No earlier lookup evidence is available." action={row=>openRecord(module,row)} /></section>}
    {module==='peppol-catalogue'&&record.participant&&<section className="panel peppol-panel"><h2>Related discovery</h2><Table rows={dataset.lookups.filter(row=>row.participant===record.participant && row.metadata===record.metadata)} fields={[[ 'participant','Participant'],['metadata','Metadata reference'],['result','Result']]} title="Related discovery" empty="No matching participant discovery record." action={row=>openRecord('smp-lookups',row)} /></section>}
    {module==='access-points'&&<>
      <section className="panel peppol-panel"><h2>Assigned participants</h2><Table rows={participants} fields={[[ 'participant','Participant ID'],['tenant','Tenant'],['entity','Legal entity'],['activation','Activation']]} title="Assigned participants" empty="No matching participant configuration." action={row=><Link to={peppolPath('participants',environment,row.id)}>View participant</Link>} /></section>
      <section className="panel peppol-panel"><h2>Message activity</h2><Table rows={messages} fields={[[ 'transport','Transport ID'],['at','Submitted'],['as4','AS4'],['mdn','MDN / receipt']]} title="Message activity" empty="No transport evidence is available." action={row=>openRecord('as4-messages',row)} /></section>
    </>}
    {module==='as4-messages'&&<section className="panel peppol-panel"><h2>Message timeline</h2>
      {record.events.length ? <ol className="peppol-timeline">{[...record.events].sort((a,b)=>time(a.at)-time(b.at)).map((event,index)=><li key={event.id??index}><strong>{values(event.name)}</strong><time>{values(event.at)}</time><Tag value={event.result} /></li>)}</ol> : <PageState message="No additional message events recorded." />}
    </section>}
    {module==='certificates'&&<section className="panel peppol-panel"><h2>Renewal history</h2><PageState message="No renewal events are available." /></section>}
    {module==='routing-failures'&&<section className="panel peppol-panel"><h2>Retry history</h2><Table rows={history} fields={[[ 'transaction','Original transaction'],['transport','Original transport'],['at','Recorded'],['actor','Actor'],['reason','Reason'],['result','Result']]} title="Retry history" empty="No retries recorded." /></section>}
  </>
}

function Overview({ dataset,certificates,failures,environment,demo,canSmp,can,retries }) {
  const succeeded = dataset.lookups.filter(row=>row.result==='Successful').length
  const failed = dataset.lookups.filter(row=>row.result==='Failed').length
  const submitted = dataset.messages.filter(row=>row.as4==='Submitted').length
  const pending = dataset.messages.filter(row=>row.mdn==='Pending').length
  const expiring = certificates.filter(row=>row.status==='Expiring Soon').length
  const counts = [
    ['Total participants',dataset.participants.length],['Successful SMP lookups',canSmp?succeeded:null],['Failed SMP lookups',canSmp?failed:null],['Access Point status','Not Checked'],
    ['Messages submitted',submitted],['MDN / receipt pending',pending],['Routing failures',failures.length],['Certificates expiring soon',expiring],
  ]
  const health = ['Not Checked',canSmp&&failed?'Warning':'Not Checked','Not Checked',dataset.messages.some(row=>row.as4==='Failed')?'Warning':'Unknown',pending?'Warning':'Unknown',expiring?'Warning':'Unknown',failures.length?'Warning':'Unknown']
  const recent = [
    ...(canSmp?dataset.lookups.map(row=>({...row,name:'SMP lookup',related:row.participant,target:'smp-lookups'})):[]),
    ...dataset.messages.flatMap(row=>row.at?[{...row,name:'AS4 submission',related:row.transport,result:row.as4,target:'as4-messages'},...(row.receiptAt?[{...row,id:row.id+'-receipt',recordId:row.id,at:row.receiptAt,name:'MDN / receipt',related:row.transport,result:row.mdn,target:'as4-messages'}]:[])]:[]),
    ...failures.map(row=>({...row,name:'Routing failure',related:row.transaction,result:'Failed',target:'routing-failures'})),
    ...Object.values(retries).filter(row=>row.environment===environment && failures.some(failure=>failure.id===row.failureId)).map(row=>({...row,name:'Transport retry recorded',related:row.transaction,recordId:row.failureId,target:'routing-failures'})),
    ...certificates.filter(row=>row.status==='Expiring Soon' && row.checked).map(row=>({...row,name:'Certificate expiry warning',related:row.reference,at:row.checked,result:row.status,target:'certificates'})),
  ].sort((a,b)=>time(b.at)-time(a.at)).slice(0,8)
  return <>
    <dl className="phase-tenant-kpis peppol-kpis">{counts.map(([label,value])=><div key={label} className="panel"><dt>{label}</dt><dd>{value == null || (value===0 && !(demo&&environment==='Sandbox'))?<small>Unavailable</small>:value}</dd></div>)}</dl>
    <section className="panel peppol-panel"><h2>Operational health</h2><dl className="peppol-health">{statusLinks.map(([label,target],index)=>
      can(peppolModules.find(([module])=>module===target)?.[2] ?? 'peppol:view') && <div key={label}><dt><Link to={peppolPath(target,environment)}>{label}</Link></dt><dd><Tag value={health[index]} /></dd></div>)}</dl></section>
    <section className="panel peppol-panel"><h2>Recent operational activity</h2><Table rows={recent} fields={[[ 'name','Event'],['related','Participant / transaction'],['environment','Environment'],['at','Timestamp'],['result','Result']]} title="Recent operational activity" empty="No operational events are available." action={row=><Link to={peppolPath(row.target,environment,row.recordId ?? row.id)}>View evidence</Link>} /></section>
  </>
}
