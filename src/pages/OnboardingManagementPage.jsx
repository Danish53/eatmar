import { previewFixtures } from '../app/previewMode.js'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import TenantInviteDialog from '../features/tenants/TenantInviteDialog.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { registerOnboarding, manageOnboardingInvitation, reviewApplication, tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { applicationStatus, appointmentBlocker, emaraTaxSource, setupPending, applicationSections, applicationStatuses, completion, invitationStatus, requiredDocuments, reviewable, submissionProblem } from '../features/tenants/onboardingApplicationModel.js'
import { eligibleParents } from '../features/tenants/tenantDirectoryModel.js'
import { schema } from '../features/tenants/OnboardingApplicationFields.jsx'
import { formatTenantDate } from '../features/tenants/model.js'
import '../styles/applicationOnboarding.css'

const base = '/operations/onboarding'
const names = (application, tenant) => application.draft.company?.name || tenant.name
const dash = '—'

export default function OnboardingManagementPage() {
  const { applicationId } = useParams()
  const tenants = useLocalTenants()
  if (!isTenantPreview() || !previewFixtures) return <section className="tenants-view"><PageHeader title="Onboarding" /><PageState message="Onboarding review is available in the development preview." /></section>
  if (applicationId) {
    const tenant = tenants.find(({onboarding}) => onboarding?.id === applicationId)
    return tenant ? <Review key={applicationId} tenant={tenant} tenants={tenants} /> : <PageState type="error" message="Application not found." />
  }
  return <Directory tenants={tenants} />
}

function Directory({ tenants }) {
  const [params,setParams] = useSearchParams()
  const [dialog,setDialog] = useState(null)
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const applications = tenants.flatMap((tenant) => tenant.onboarding ? [{ ...tenant.onboarding,tenant,id:tenant.onboarding.id }] : [])
  const invites = tenants.flatMap((tenant) => tenant.invitation ? [{ ...tenant.invitation,tenant }] : [])
  const inviteView = params.get('view') === 'invitations'
  const status = params.get('status') ?? ''
  const source = params.get('source') ?? ''
  const search = params.get('search') ?? ''
  const type = params.get('type') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const reviewer = params.get('reviewer') ?? ''
  const rows = (inviteView ? invites : applications).filter((row) => {
    const date = (inviteView ? row.sentAt : row.submittedAt)?.slice(0,10)
    return (!status || (inviteView ? invitationStatus(row) : applicationStatus(row.status)) === status) && (!type || (row.draft?.company?.type ?? row.tenant.type ?? 'Parent Company') === type)
      && (!source || row.source === source) && (!from || date >= from) && (!to || date <= to) && (!reviewer || row.reviewer === reviewer)
      && [row.id,row.tenant.id,row.tenant.name,row.draft?.company?.name,row.appointment?.reference,inviteView && row.email].some((value) => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))
  })
  const pages = Math.max(1,Math.ceil(rows.length / 10))
  const page = Math.min(pages,Math.max(1,Math.floor(Number(params.get('page')) || 1)))
  const statuses = inviteView ? ['Sent','Accepted','Expired','Revoked'] : applicationStatuses

  function filter(key,value) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key,value)
    else next.delete(key)
    setParams(next,{ replace:key === 'search' })
  }
  function saved(message) { setDialog(null);setNotice(message) }
  const columns = inviteView ? [
    {id:'id',label:'Invitation ID'}, {id:'company',label:'Company',render:(row)=>row.tenant.name}, {id:'email',label:'Business email'},
    {id:'type',label:'Tenant type',render:(row)=>row.tenant.type ?? 'Parent Company'},
    {id:'sentAt',label:'Sent',render:(row)=>formatTenantDate(row.sentAt)}, {id:'expiresAt',label:'Expires',render:(row)=>formatTenantDate(row.expiresAt)},
    {id:'status',label:'Status',render:(row)=><TenantPill value={invitationStatus(row)} />},
    {id:'actions',label:'Actions',render:(row)=><div className="tenant-actions">{['View','Resend','Revoke'].filter((action)=>action==='View'||['Sent','Expired'].includes(invitationStatus(row))).map((action)=><button key={action} type="button" className="tenant-link-button" onClick={()=>{setError('');setDialog({action,row})}}>{action}</button>)}</div>},
  ] : [
    {id:'id',label:'Application ID'}, {id:'company',label:'Company',render:(row)=>names(row,row.tenant)},
    {id:'tenant',label:'Tenant ID',render:(row)=>row.tenant.id}, {id:'type',label:'Tenant type',render:(row)=>row.draft.company?.type ?? row.tenant.type ?? 'Parent Company'},
    {id:'source',label:'Source'}, {id:'submittedAt',label:'Submitted',render:(row)=>formatTenantDate(row.submittedAt)},
    {id:'documents',label:'Documents',render:(row)=>Object.values(row.draft.documents ?? {}).filter((doc)=>doc.status==='Verified').length + ' verified'},
    {id:'status',label:'Status',render:(row)=><TenantPill value={applicationStatus(row.status)} />}, {id:'reviewer',label:'Assigned to',render:(row)=>row.reviewer ?? dash},
    {id:'actions',label:'Actions',render:(row)=><Link to={base+'/'+row.id}>View application</Link>},
  ]
  return <div className="tenants-view super-tenants">
    <PageHeader title="Onboarding" actions={<div className="tenant-actions">
      {inviteView && <button type="button" className="tenant-secondary" onClick={()=>setDialog({action:'Invite'})}>Invite Customer</button>}
      <button type="button" className="tenant-primary" onClick={()=>{setError('');setDialog({action:'Record appointment'})}}>Record EmaraTax Appointment</button>
    </div>} />
    {notice && <p className="company-success" role="status">{notice}</p>}
    <dl className="phase-tenant-kpis">{[['Total applications',applications.length], ...[['Submitted','Pending review'],['Under Review','Under review'],['Action Required','Action required'],[setupPending,'Setup pending'],['Rejected','Rejected']].map(([key,label])=>[label,applications.filter((row)=>applicationStatus(row.status)===key).length])].map(([label,total])=><div className="panel" key={label}><dt>{label}</dt><dd>{total}</dd></div>)}</dl>
    <section className="panel tenant-list-panel">
      <div className="company-view-switch" role="group" aria-label="Onboarding workspace"><button type="button" aria-pressed={!inviteView} onClick={()=>setParams({})}>Applications</button><button type="button" aria-pressed={inviteView} onClick={()=>setParams({view:'invitations'})}>Invitations</button></div>
      {!inviteView && <div className="company-view-switch onboarding-status-tabs" role="group" aria-label="Application status">{['',...statuses].map((value)=><button key={value} type="button" aria-pressed={status===value} onClick={()=>filter('status',value)}>{value || 'All Applications'}</button>)}</div>}
      <div className="tenant-filters onboarding-filters">
        <label>Search<input type="search" value={search} onChange={(event)=>filter('search',event.target.value)} placeholder="Company, ID or reference" /></label>
        <label>Tenant type<select value={type} onChange={(event)=>filter('type',event.target.value)}><option value="">All</option><option>Parent Company</option><option>Subsidiary</option></select></label>
        {!inviteView && <label>Source<select value={source} onChange={(event)=>filter('source',event.target.value)}><option value="">All sources</option><option>{emaraTaxSource}</option><option>Self-Registration</option><option>Invitation</option></select></label>}
        <label>Status<select value={status} onChange={(event)=>filter('status',event.target.value)}><option value="">All</option>{statuses.map((value)=><option key={value}>{value}</option>)}</select></label>
        <label>{inviteView?'Sent from':'Submitted from'}<input type="date" value={from} onChange={(event)=>filter('from',event.target.value)} /></label>
        <label>{inviteView?'Sent to':'Submitted to'}<input type="date" value={to} onChange={(event)=>filter('to',event.target.value)} /></label>
        {!inviteView && <label>Reviewer<select value={reviewer} onChange={(event)=>filter('reviewer',event.target.value)}><option value="">All</option>{[...new Set(applications.map((row)=>row.reviewer).filter(Boolean))].map((value)=><option key={value}>{value}</option>)}</select></label>}
        <button type="button" className="tenant-secondary" onClick={()=>setParams(inviteView ? {view:'invitations'} : {})}>Clear filters</button>
      </div>
      <DataTable className="tenant-table phase-tenant-table" label={inviteView?'Invitations':'Applications'} columns={columns} rows={rows.slice((page-1)*10,page*10)} emptyMessage={inviteView?'No matching invitations.':'No matching applications.'} />
      <footer className="tenant-pagination"><span>{rows.length} results · Page {page} of {pages}</span><div><button disabled={page<=1} onClick={()=>filter('page',page-1)}>Previous</button><button disabled={page>=pages} onClick={()=>filter('page',page+1)}>Next</button></div></footer>
    </section>
    {dialog?.action === 'Record appointment' && <UserDialog title="Record EmaraTax Appointment" label="Record appointment" showClose error={error} close={()=>setDialog(null)} submit={(event)=>{
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      try {
        registerOnboarding({ name:data.get('company'), email:data.get('email'), referral:{ reference:data.get('reference'), evidence:data.get('evidence') } })
        setParams({source:emaraTaxSource})
        saved('Appointment evidence recorded in this browser.')
      } catch (failure) { setError(failure.message) }
    }}>
      <p className="tenant-muted">Record evidence after the customer selects this ASP in EmaraTax. Use an evidence reference from your records.</p>
      <label>Company name<input name="company" required maxLength={120} /></label>
      <label>Business email<input name="email" type="email" required maxLength={254} /></label>
      <label>Appointment reference<input name="reference" required maxLength={120} /></label>
      <label>Evidence reference<input name="evidence" required maxLength={160} /></label>
    </UserDialog>}
    {dialog?.action === 'Invite' && <TenantInviteDialog close={()=>setDialog(null)} saved={saved} />}
    {dialog?.row && <UserDialog title={dialog.action+' invitation'} label={dialog.action==='View'?'Done':dialog.action} showClose error={error} close={()=>setDialog(null)} submit={(event)=>{
      event.preventDefault()
      if(dialog.action==='View'){setDialog(null);return}
      try { manageOnboardingInvitation(dialog.row.id,dialog.action,new FormData(event.currentTarget).get('reason') ?? '');saved('Invitation updated in this browser.') }
      catch(failure){setError(failure.message)}
    }}>
      <strong>{dialog.row.tenant.name}</strong><span>{dialog.row.email}</span><TenantPill value={invitationStatus(dialog.row)} />
      {dialog.action==='View' && invitationStatus(dialog.row)==='Sent' && <Link to={'/onboarding/invitation/'+dialog.row.id}>Open invitation preview</Link>}
      {dialog.action==='Revoke' && <label>Reason<textarea name="reason" required maxLength={500} /></label>}
    </UserDialog>}
  </div>
}

function Facts({ items }) {
  return <dl className="tenant-facts">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || dash}</dd></div>)}</dl>
}

function Review({ tenant, tenants }) {
  const application = tenant.onboarding
  const draft = application.draft
  const [params,setParams] = useSearchParams()
  const [dialog,setDialog] = useState(null)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [correctionSection,setCorrectionSection] = useState('company')
  const tabs = [['overview','Overview'],...applicationSections,['history','Review history']]
  const [tab,title] = tabs.find(([id])=>id===params.get('tab')) ?? tabs[0]
  const docs = Object.values(draft.documents ?? {})
  const missing = requiredDocuments(draft).filter(([id])=>draft.documents?.[id]?.status!=='Verified')
  const approvalBlocker = appointmentBlocker(application) || (draft.company?.type === 'Subsidiary' && draft.company?.parentId && !eligibleParents(tenants,tenant.id).some(({id})=>id===draft.company.parentId) ? 'The selected parent is no longer eligible.' : '') || submissionProblem(draft) || (missing.length ? 'Verify required documents: ' + missing.map(([,name])=>name).join(', ') : application.corrections?.length ? 'Resolve correction requests.' : '')
  const parent = tenants.find(({ id })=>id===draft.company?.parentId)
  function open(action,doc){setError('');setCorrectionSection('company');setDialog({action,doc})}
  function submit(event) {
    event.preventDefault()
    if (dialog.action === 'View metadata') { setDialog(null);return }
    const values=Object.fromEntries(new FormData(event.currentTarget))
    try { reviewApplication(application.id,dialog.action,{ ...values,section:dialog.action==='Request replacement'?'documents':values.section,documentId:dialog.doc?.id ?? values.documentId });setDialog(null);setNotice('Application updated in this browser.') }
    catch(failure){setError(failure.message)}
  }
  const docColumns = [
    {id:'name',label:'Document'}, {id:'fileName',label:'File name'}, {id:'size',label:'Size',render:(doc)=>Math.ceil(doc.size/1024)+' KB'}, {id:'uploaded',label:'Selected',render:(doc)=>formatTenantDate(doc.uploaded)},
    {id:'status',label:'Status',render:(doc)=><TenantPill value={doc.status} />},
    {id:'actions',label:'Actions',render:(doc)=><div className="tenant-actions">{['View metadata',...(reviewable(application)?[...(['Uploaded','Pending Review'].includes(doc.status)?['Verify document','Reject document']:[]),'Request replacement']:[])].map((action)=><button type="button" className="tenant-link-button" key={action} onClick={()=>open(action,doc)}>{action}</button>)}</div>},
  ]
  return <div className="tenants-view tenant-record super-tenants">
    <Link className="tenant-back" to={base}>Back to onboarding</Link>
    <header className="panel tenant-record-header"><div className="tenant-record-title"><div><h1>{names(application,tenant)}</h1><TenantPill value={applicationStatus(application.status)} /></div>
      <div className="tenant-actions">
        {application.status==='Submitted' && <button className="tenant-secondary" onClick={()=>open('Start review')}>Start review</button>}
        {reviewable(application) && <><button className="tenant-secondary" onClick={()=>open('Request changes')}>Request changes</button><button className="tenant-secondary" onClick={()=>open('Reject application')}>Reject</button><button className="tenant-primary" disabled={Boolean(approvalBlocker)} onClick={()=>open('Approve application')}>Approve</button></>}
        {application.appointment && !application.appointment.reviewedAt && ['Draft','Submitted','Under Review','Action Required'].includes(application.status) && <button type="button" className="tenant-secondary" onClick={()=>open('Review appointment evidence')}>Review appointment evidence</button>}
      </div>
    </div><Facts items={[[ 'Application ID',application.id],['Tenant ID',<Link to={tenantBase+'/'+tenant.id}>{tenant.id}</Link>],['Tenant type',draft.company?.type],['Tenant status',tenant.status],['Source',application.source],['Appointment reference',application.appointment?.reference],['Submitted',formatTenantDate(application.submittedAt)],['Reviewer',application.reviewer]]} /></header>
    {notice && <p className="company-success" role="status">{notice}</p>}
    {applicationStatus(application.status) === setupPending && tenant.status !== 'Active' && <div className="phase-tenant-toolbar"><p className="status-warning">Peppol setup, testing and go-live approval are pending.</p><Link className="tenant-secondary" to={'/operations/go-live/' + tenant.id}>Open Go-Live Readiness</Link></div>}
    {reviewable(application) && approvalBlocker && <p className="status-warning">{approvalBlocker}</p>}
    <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs" aria-label="Review sections">{tabs.map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setParams({tab:id})}>{label}</button>)}</nav>
      <div className="tenant-record-content"><h2>{title}</h2>
        {tab==='overview' && <Facts items={[[ 'Appointment review',application.appointment ? application.appointment.reviewedAt ? 'Manually reviewed' : 'Awaiting review' : 'Awaiting appointment evidence'],['Evidence reference',application.appointment?.evidence],['Commercial agreement',application.appointment?.agreement],['Appointment reviewer',application.appointment?.reviewer],['Review note',application.appointment?.reviewNote],[ 'Completion',completion(draft)+'%'],['Documents',docs.length],['Verified', docs.filter(({status})=>status==='Verified').length+' of '+docs.length],['Tenant status',tenant.status],['Rejection reason',application.rejection]]} />}
        {schema[tab] && <Facts items={[...schema[tab].map(([id,label])=>[label,draft[tab]?.[id]]),...(tab==='tax'?[['Authority verification','Not available']]:[])]} />}
        {tab==='structure' && <><Facts items={[[ 'Parent company',parent && <Link to={tenantBase+'/'+parent.id}>{parent.name}</Link>],['Subsidiary information',draft.structure?.subsidiaries]]} /><DataTable className="tenant-table" label="Branches" rows={draft.structure?.branches ?? []} columns={[{id:'name',label:'Branch'},{id:'code',label:'Code'},{id:'address',label:'Address'},{id:'city',label:'City'},{id:'emirate',label:'Emirate'}]} emptyMessage="No branches supplied." /></>}
        {tab==='documents' && <DataTable className="tenant-table" label="Documents" rows={docs} columns={docColumns} emptyMessage="No document metadata submitted." />}
        {tab==='history' && <DataTable className="tenant-table" label="Preview review history" rows={application.events} columns={[{id:'action',label:'Activity'},{id:'at',label:'Date and time',render:(row)=>new Date(row.at).toLocaleString('en-AE',{timeZone:'Asia/Dubai'})},{id:'actor',label:'Performed by'},{id:'reason',label:'Note'}]} emptyMessage="No review activity." />}
      </div>
    </section>
    {dialog && <UserDialog title={dialog.action} label={dialog.action==='View metadata'?'Done':'Confirm'} showClose close={()=>setDialog(null)} error={error} submit={submit}>
      <strong>{dialog.doc?.name ?? names(application,tenant)}</strong>
      {dialog.action==='View metadata' && <Facts items={[[ 'File',dialog.doc.fileName],['Status',dialog.doc.status],['Reason',dialog.doc.reason],['File content','Unavailable in preview']]} />}
      {dialog.action==='Review appointment evidence' && <>
        <Facts items={[[ 'Appointment reference',application.appointment.reference],['Evidence reference',application.appointment.evidence]]} />
        <label>Commercial agreement reference<input name="agreement" required maxLength={120} /></label>
        <label className="customer-check"><input type="checkbox" name="confirmed" required /> Appointment evidence matches this company and ASP</label>
        <label>Manual review note<textarea name="reason" required rows={3} maxLength={500} /></label>
      </>}
      {dialog.action==='Approve application' && <Facts items={[[ 'Application ID',application.id],['Tenant ID',tenant.id],['Required documents','Verified in preview'],['Legal & tax','Application fields checked. Authority verification unavailable.']]} />}
      {dialog.action==='Request changes' && <>
        <label>Section<select name="section" value={correctionSection} onChange={(event)=>setCorrectionSection(event.target.value)}>{applicationSections.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        {correctionSection==='documents' && <label>Document<select name="documentId"><option value="">All documents</option>{docs.map((doc)=><option key={doc.id} value={doc.id}>{doc.name}</option>)}</select></label>}
      </>}
      {['Reject application','Request changes','Request replacement','Reject document','Approve application'].includes(dialog.action) && <label>{dialog.action==='Approve application'?'Approval note':'Reason'}<textarea name="reason" rows={3} maxLength={500} required={dialog.action!=='Approve application'} /></label>}
    </UserDialog>}
  </div>
}
