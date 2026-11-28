import { previewFixtures } from '../app/previewMode.js'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import DataTable from '../components/DataTable.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import ReadinessActionDialog from '../features/tenants/ReadinessActionDialog.jsx'
import { useLocalTenants, tenantBase } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { formatTenantDate } from '../features/tenants/model.js'
import { companyType } from '../features/tenants/tenantDirectoryModel.js'
import { approved, certificateStatus, currentMembership, entityName, environments, gateBlocker, gates, groupRecords, mask, modulePath, modules, production, readiness, taxProfile, verificationStatuses } from '../features/tenants/readinessModel.js'
import { getOperationsData, peppolPath } from '../features/peppol/operationsModel.js'
import '../styles/taxPeppol.css'

const badge = (value) => <TenantPill value={value || 'Unavailable'} />
const timestamp = (value) => value ? new Date(value).toLocaleString('en-AE',{timeZone:'Asia/Dubai'}) : '—'
const labelOf = (rows,id) => rows.find(row=>row.id===id)?.name ?? '—'
const col = (id,label,render) => ({ id,label,render })
const facts = (record, fields) => fields.map(([key,name])=>[name,record?.[key]])
const groupMembers = (group) => group.members.filter(member=>currentMembership(member))
function Facts({ items }) {
  return <dl className="tenant-facts phase4-facts">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
}
function History({ rows }) {
  return <DataTable label="Change history" className="tenant-table phase4-table" rows={rows} emptyMessage="No review history recorded." columns={[
    col('action','Action'),col('actor','Actor'),col('at','Date and time',row=>timestamp(row.at)),col('reason','Reason'),col('evidence','Evidence'),
    col('change','Recorded changes',row=><details><summary>View values</summary><dl className="phase4-values"><dt>Previous</dt><dd>{JSON.stringify(row.before) ?? '—'}</dd><dt>New</dt><dd>{JSON.stringify(row.after) ?? '—'}</dd></dl></details>),
  ]} />
}

export default function TaxPeppolPage({ module }) {
  const rows = useLocalTenants()
  const { entityId } = useParams()
  const [params,setParams] = useSearchParams()
  const [dialog,setDialog] = useState(null)
  const [notice,setNotice] = useState('')
  if (!isTenantPreview() || !previewFixtures) return <PageState type="error" message="Tax and Peppol management requires the Super Admin development preview." />
  const [id,title,kind] = modules.find(([key])=>key===module)
  const base = modulePath(id)
  const entities = rows.filter(row=>row.legalEntityId && row.status!=='Invited')
  const groups = groupRecords(entities)
  const environment = (params.get('environment') ?? params.get('Environment')) === 'Sandbox' ? 'Sandbox' : 'Production'
  const group = kind==='groups' ? groups.find(row=>row.id===entityId) : null
  const tenant = entities.find(row=>row.id===(group?.representativeId ?? entityId))
  const participant = tenant?.phase4?.participants?.[environment]
  const editable = tenant && tenant.status !== 'Archived' && tenant.grant?.status !== 'Revoked'
  const open = (action,extra={})=>setDialog({action,tenant,group,environment,participant,...extra})
  const button = (action,label=action,extra)=> <button type="button" className="tenant-secondary" onClick={()=>open(action,extra)}>{label}</button>
  const saved = (message)=>{setDialog(null);setNotice(message)}
  if (entityId && (!tenant || (kind==='groups'&&!group) || (kind==='readiness'&&!approved(tenant)))) return <PageState type="error" message="This entity record is unavailable." />

  return <div className="tenants-view super-tenants phase4-workspace">
    {entityId && <Link className="tenant-back" to={kind==='participant'?base+'?environment='+environment:base}>Back to {title}</Link>}
    <PageHeader title={entityId ? (group?.name || entityName(tenant)) : title} actions={!entityId && kind==='groups' ? button('Create Tax Group') : undefined} />
    {notice && <p role="status" className="company-success">{notice}</p>}
    {entityId ? <Detail key={module+entityId} {...{kind,tenant,participant,environment,group,groups,entities,editable,button,open,params,setParams}} /> :
      <Directory {...{kind,base,entities,groups,environment,params,setParams}} />}
    {dialog && <ReadinessActionDialog dialog={dialog} rows={rows} close={()=>setDialog(null)} saved={saved} />}
  </div>
}

function Directory({ kind,base,entities,groups,environment,params,setParams }) {
  const list = kind==='groups' ? groups : kind==='readiness' ? entities.filter(approved) : kind==='participant' ? entities.map(tenant=>({ ...tenant, tenantId:tenant.id, environment, participant:tenant.phase4?.participants?.[environment] })) : entities
  const entity = row=>kind==='groups' ? entities.find(item=>item.id===row.representativeId) : row
  const link = row=>base+'/'+encodeURIComponent(row.tenantId ?? row.id)+(kind==='participant'?'?environment='+row.environment:'')
  const columns = {
    tax:[col('entity','Legal entity',row=>entityName(row)),col('tenant','Tenant / Parent',row=>row.parentId?labelOf(entities,row.parentId):row.name),col('type','Entity type',companyType),col('trn','TRN',row=>mask(taxProfile(row).trn)),col('tin','TIN',row=>mask(taxProfile(row).tin)),col('registration','Registration',row=>taxProfile(row).registration),col('verification','Verification',row=>badge(taxProfile(row).verification)),col('verified','Last verified',row=>formatTenantDate(taxProfile(row).reviewedAt)),col('reverify','Reverification',row=>taxProfile(row).reverify?'Required':'—')],
    groups:[col('reference','Group reference'),col('name','Group name'),col('representative','Representative',row=>labelOf(entities,row.representativeId)),col('count','Members',row=>groupMembers(row).length),col('status','Group status',()=>badge('Recorded')),col('verification','Verification',row=>badge(row.verification)),col('effectiveFrom','Effective from',row=>formatTenantDate(row.effectiveFrom)),col('verified','Last reviewed',row=>formatTenantDate(row.reviewedAt))],
    participant:[col('identifier','Participant ID',row=>row.participant?.identifier ?? 'Not configured'),col('entity','Legal entity',entityName),col('tenant','Tenant',row=>row.name),col('scheme','Scheme',row=>row.participant?.scheme),col('registration','Registration',row=>badge(row.participant?.registration)),col('activation','Activation',row=>badge(row.participant?.activation)),col('smp','Recorded SMP review',row=>badge(row.participant?.smp ?? 'Not Checked')),col('documents','Document types',row=>row.participant?.documents),col('processes','Processes',row=>row.participant?.processes),col('certificate','Certificate',row=>badge(certificateStatus(row.participant))),col('accessPoint','Access Point',row=>row.participant?.accessPoint),col('environment','Environment'),col('last','Last recorded check',row=>timestamp(row.participant?.lastChecked))],
    readiness:[col('tenant','Tenant',row=>row.name),col('entity','Legal entity',entityName),col('participant','Production participant',row=>production(row)?.identifier ?? 'Not configured'),...gates.filter(([key])=>['tax','participant','technical','integration','invoice','reporting'].includes(key)).map(([key,name])=>col(key,name,row=>badge(row.phase4?.gates?.[key]?.status ?? 'Not Started'))),col('readiness','Readiness',row=>badge(readiness(row,groups).status)),col('status','Operational status',row=>badge(row.status))],
  }[kind]
  const filters = {
    tax:[['Tenant',row=>row.name],['Entity type',companyType],['Verification',row=>taxProfile(row).verification],['Registration',row=>taxProfile(row).registration]],
    groups:[['Verification',row=>row.verification],['Representative',row=>labelOf(entities,row.representativeId)]],
    participant:[['Tenant',row=>row.name],['Legal entity',entityName],['Participant ID',row=>row.participant?.identifier],['Scheme',row=>row.participant?.scheme],['Registration',row=>row.participant?.registration],['Participant status',row=>row.participant?.activation ?? 'Unavailable'],['SMP',row=>row.participant?.smp ?? 'Not Checked'],['Certificate',row=>certificateStatus(row.participant)],['Access Point',row=>row.participant?.accessPoint]],
    readiness:[['Tenant',row=>row.name],['Legal entity',entityName],['Readiness',row=>readiness(row,groups).status],['Environment',()=>'Production'],['Testing',row=>row.phase4?.gates?.invoice?.status ?? 'Not Started'],['Final approval',row=>row.phase4?.decision?'Recorded':'Pending']],
  }[kind]
  const search = params.get('q') ?? ''
  const results = list.filter(row=>filters.every(([label,get])=>!params.get(label)||params.get(label)===get(row)) &&
    [entity(row)?.name,entity(row)?.legalName,entity(row)?.id,row.name,row.reference,row.participant?.identifier,...(kind==='tax'?[taxProfile(row).trn,taxProfile(row).tin]:[])].some(value=>String(value ?? '').toLowerCase().includes(search.trim().toLowerCase())))
  if (kind==='participant' && params.get('sort')==='checked') results.sort((a,b)=>(Date.parse(b.participant?.lastChecked)||0)-(Date.parse(a.participant?.lastChecked)||0))
  const pages = Math.max(1,Math.ceil(results.length/10))
  const page = Math.min(pages,Math.max(1,Math.floor(Number(params.get('page'))||1)))
  function filter(key,value) {
    const next = new URLSearchParams(params)
    if (key!=='page') next.delete('page')
    if (value) next.set(key,value)
    else next.delete(key)
    setParams(next,{replace:key==='q'})
  }
  return <section className="panel tenant-list-panel">
    <div className="tenant-filters phase4-filters">
      {kind==='participant' && <label>Environment<select value={environment} onChange={event=>setParams({environment:event.target.value})}>{environments.map(value=><option key={value}>{value}</option>)}</select></label>}
      <label>Search<input type="search" value={search} onChange={event=>filter('q',event.target.value)} placeholder={kind==='tax'?'Entity, tenant, TRN or TIN':'Name or reference'} /></label>
      {filters.map(([label,get])=><label key={label}>{label}<select value={params.get(label)??''} onChange={event=>filter(label,event.target.value)}><option value="">All</option>{[...new Set(list.map(get).filter(Boolean))].sort().map(value=><option key={value}>{value}</option>)}</select></label>)}
      {kind==='participant' && <label>Sort by<select value={params.get('sort')??''} onChange={event=>filter('sort',event.target.value)}><option value="">Default</option><option value="checked">Last checked</option></select></label>}
      <button type="button" className="tenant-secondary" onClick={()=>setParams(kind==='participant'?{environment}:{})}>Clear filters</button>
    </div>
    <DataTable label="Entity records" className="tenant-table phase4-table" columns={[...columns,col('actions','Actions',row=><Link to={link(row)}>View details</Link>)]} rows={results.slice((page-1)*10,page*10)} emptyMessage={list.length?'No records match these filters.':'No records available.'} />
    <footer className="tenant-pagination"><span>{results.length} results · Page {page} of {pages}</span><div><button type="button" disabled={page<=1} onClick={()=>filter('page',page-1)}>Previous</button><button type="button" disabled={page>=pages} onClick={()=>filter('page',page+1)}>Next</button></div></footer>
  </section>
}

function Detail({ kind,tenant,participant,environment,group,groups,entities,editable,button,open,params,setParams }) {
  const tax = taxProfile(tenant)
  const parent = entities.find(row=>row.id===tenant.parentId)
  const summary = readiness(tenant,groups)
  const tabs = {tax:['Tax profile','Verification','Change history'],groups:['Group details','Members','Change history'],participant:['Participant','SMP metadata','Endpoint & certificate','Operational activity','Change history'],readiness:['Readiness checklist','Change history']}[kind]
  const tab = tabs.includes(params.get('tab')) ? params.get('tab') : tabs[0]
  const choose = (key,value)=>{const next=new URLSearchParams(params);next.set(key,value);setParams(next)}
  const history = (tenant.phase4?.history ?? []).filter(row=>kind==='tax'?row.action.toLowerCase().includes('tax')&&!row.action.includes('Group'):kind==='groups'?row.after?.id===group.id:kind==='participant'?row.after?.environment===environment:row.action.startsWith('Review gate') || row.action==='Approve go-live')
  return <>
    <section className="panel tenant-record-header">
      <Facts items={[[ 'Legal entity',entityName(tenant)],['Entity ID',tenant.legalEntityId],['Tenant',<Link to={tenantBase+'/'+tenant.id}>{tenant.name}</Link>],['Entity type',companyType(tenant)],['Parent company',parent && <Link to={tenantBase+'/'+parent.id}>{entityName(parent)}</Link>],['Country',tenant.country ?? 'AE'],['Emirate',tenant.emirate],['Registered address',tenant.profile?.address]]} />
      {kind==='participant'&&<label className="phase4-environment">Environment<select value={environment} onChange={event=>choose('environment',event.target.value)}>{environments.map(value=><option key={value}>{value}</option>)}</select></label>}
      {kind==='readiness'&&<Facts items={[[ 'Participant ID',production(tenant)?.identifier],['Onboarding status',tenant.onboarding?.status],['Operational status',badge(tenant.status)],['Overall readiness',badge(summary.status)],['Reviewer / owner',tenant.phase4?.decision?.actor ?? tenant.onboarding?.reviewer],['Last updated',timestamp(tenant.updatedAt)]]} />}
    </section>
    <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs phase4-tabs" aria-label="Details sections">{tabs.map(value=><button className="tenant-link-button" type="button" key={value} aria-pressed={tab===value} onClick={()=>choose('tab',value)}>{value}</button>)}</nav>
      <div className="tenant-record-content phase4-content">
        {tab==='Tax profile'&&<><Facts items={[...facts(tax,[['trn','TRN'],['tin','TIN'],['registrationType','Registration type'],['registration','Registration status'],['effectiveFrom','Effective from'],['effectiveTo','Effective to'],['groupReference','Tax Group reference']]),['Current membership',groups.filter(group=>groupMembers(group).some(member=>member.tenantId===tenant.id)).map(group=><Link key={group.id} to={modulePath('tax-groups')+'/'+group.id}>{group.reference}</Link> )],['Tax Group status',groups.some(group=>groupMembers(group).some(member=>member.tenantId===tenant.id))?'Recorded':tax.groupReference||tenant.vatGroup?.member?'Pending review':'Not Applicable']]} />{editable&&button('Update tax profile')}</>}
        {tab==='Verification'&&<><Facts items={[['Verification status',badge(tax.verification)],...facts(tax,[['source','Verification source'],['reviewer','Reviewed by'],['evidence','Evidence reference'],['result','Last result']]),['Reviewed',timestamp(tax.reviewedAt)],['Reverification',tax.reverify?'Required':'—']]} />{editable&&<div className="tenant-actions">{button('Review tax evidence')}{button('Request reverification')}</div>}</>}
        {tab==='Group details'&&<><Facts items={[...facts(group,[['reference','Group reference'],['effectiveFrom','Effective from'],['effectiveTo','Effective to'],['source','Verification source'],['evidence','Evidence'],['reviewer','Reviewer']]),['Status','Recorded'],['Verification',badge(group.verification)],['Reviewed',timestamp(group.reviewedAt)]]} />{editable&&button('Review Tax Group')}</>}
        {tab==='Members'&&<>{editable&&button('Add Tax Group member')}<DataTable label="Group members" className="tenant-table phase4-table" rows={group.members} emptyMessage="No members recorded." columns={[
          col('entity','Legal entity',row=><Link to={modulePath('tax-profiles')+'/'+row.tenantId}>{labelOf(entities,row.tenantId)}</Link>),
          col('tin','TIN',row=>mask(taxProfile(entities.find(entity=>entity.id===row.tenantId) ?? {}).tin)),col('role','Role',row=>row.tenantId===group.representativeId?'Representative':'Member'),col('start','Effective from'),col('end','Effective to'),col('evidence','Evidence'),col('endEvidence','End evidence'),
          col('actions','Actions',row=>editable&&!row.end&&row.tenantId!==group.representativeId?button('End Tax Group membership','End membership',{member:row}):'—'),
        ]} /></>}
        {tab==='Participant'&&<><Facts items={[...facts(participant,[['identifier','Assigned participant ID'],['scheme','Scheme / format'],['registration','Registration status'],['activation','Activation status'],['accessPoint','Assigned ASP / Access Point'],['registeredAt','Registration date']]),['Environment',environment],['Status',participant?'Recorded':'Not configured']]} />{editable&&button('Record participant',participant?'Update participant':'Record participant')}</>}
        {tab==='SMP metadata'&&<><p className="tenant-muted">Manually recorded configuration and review references.</p><Facts items={[[ 'Lookup status',badge(participant?.smp ?? 'Not Checked')],['Last checked',timestamp(participant?.lastChecked)],...facts(participant,[['expected','Expected participant match'],['metadata','Service metadata reference'],['documents','Supported documents'],['processes','Supported process IDs'],['endpoint','Endpoint metadata reference'],['evidence','Review evidence']])]} />{editable&&participant&&button('Record metadata check')}</>}
        {tab==='Endpoint & certificate'&&<><Facts items={[...facts(participant,[['endpoint','Endpoint reference'],['endpointStatus','Endpoint status'],['certificate','Certificate reference'],['certificateExpiry','Certificate expiry'],['evidence','Review evidence']]),['Certificate status',badge(certificateStatus(participant))],['Last checked',timestamp(participant?.lastChecked)],['Environment',environment]]} />{['Expired','Expiring','Invalid'].includes(certificateStatus(participant))&&<p className="status-warning">Certificate status requires attention.</p>}{editable&&participant&&button('Record metadata check','Record endpoint and certificate check')}</>}
        {tab==='Readiness checklist'&&<>
          <label className="phase4-progress">{summary.passed} of {gates.length} prerequisite gates passed<progress max={gates.length} value={summary.passed} /></label>
          <DataTable label="Readiness gates" className="tenant-table phase4-table" emptyMessage="No gates available." rows={[...gates.map(gate=>({id:gate[0],gate,decision:tenant.phase4?.gates?.[gate[0]],blocker:gateBlocker(tenant,gate[0],groups)})),{id:'final',gate:['final','Final approval','All prerequisite gates pass and an authorized approver confirms go-live.'],decision:tenant.phase4?.decision?{...tenant.phase4.decision,status:'Passed'}:null}]} columns={[
            col('gate','Gate',row=>row.gate[1]),col('pass','Pass condition',row=>row.gate[2]),col('status','Status',row=>badge(row.blocker&&row.decision?.status==='Passed'?'Blocked':row.decision?.status??'Not Started')),col('evidence','Evidence',row=>row.decision?.evidence),col('reviewer','Reviewed by',row=>row.decision?.actor),col('time','Review date',row=>timestamp(row.decision?.at)),col('reason','Comments',row=>[row.decision?.reason,row.decision?.methods?.join(', ')].filter(Boolean).join(' ? ')),col('actionRequired','Action required',row=>row.decision?.requiredAction || row.blocker),
            col('actions','Actions',row=>editable&&row.id!=='final'?button('Review gate','Record review',{gate:row.gate}):'—'),
          ]} />
          {editable&&tenant.status==='Pending Approval'&&<div className="tenant-actions"><button type="button" className="tenant-primary" disabled={summary.remaining.length>0} onClick={()=>open('Approve go-live')}>Approve go-live</button></div>}
        </>}
        {tab==='Operational activity'&&<ParticipantOperations tenant={tenant} participant={participant} environment={environment} />}
        {tab==='Change history'&&<History rows={history} />}
      </div>
    </section>
  </>
}


function ParticipantOperations({ tenant, participant, environment }) {
  if (!participant?.identifier) return <PageState message="Record a participant in this environment to inspect related activity." />
  const dataset = getOperationsData([tenant],environment,true)
  const scope = (row) => row.tenantId===tenant.id && [row.participant,row.sender,row.receiver].includes(participant.identifier)
  const records = [
    ['Discovery and metadata','smp-lookups',dataset.lookups.filter(scope).map(row=>({...row,activity:row.metadata ?? row.id,result:row.result}))],
    ['Transport activity','as4-messages',dataset.messages.filter(scope).map(row=>({...row,activity:row.transport,result:[row.as4,row.mdn].join(' / ')}))],
    ['Routing failures','routing-failures',dataset.failures.filter(scope).map(row=>({...row,activity:row.transaction,result:row.error}))],
    ['Certificates','certificates',dataset.certificates.filter(scope).map(row=>({...row,activity:row.reference,at:row.checked,result:row.status}))],
  ]
  return records.map(([title,module,rows])=><section className="phase4-related-records" key={module}><h3>{title}</h3>
    <DataTable label={title} className="tenant-table phase4-table" rows={rows.sort((a,b)=>String(b.at??'').localeCompare(String(a.at??'')))} emptyMessage="No matching evidence in this environment." columns={[
      col('activity','Reference',row=><Link to={peppolPath(module,environment,row.id)}>{row.activity}</Link>),
      col('at','Timestamp',row=>timestamp(row.at)),col('result','Result'),col('environment','Environment'),
    ]} />
  </section>)
}
