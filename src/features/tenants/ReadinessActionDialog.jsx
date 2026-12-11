import { useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { updatePhase4 } from './localTenantState.js'
import { entityName, integrationMethods, verificationStatuses, gateStatuses, production, gates, taxProfile } from './readinessModel.js'

export default function ReadinessActionDialog({ dialog, rows, close, saved }) {
  const [error,setError] = useState('')
  const action = dialog.action
  const entity = dialog.tenant?.id ?? ''
  const tenant = rows.find(row=>row.id===entity)
  const tax = tenant ? taxProfile(tenant) : {}
  const part = dialog.participant ?? {}
  const refs = { environment:dialog.environment, gate:dialog.gate?.[0] }
  function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([key,value])=>[key,value.trim()]))
    const methods = new FormData(event.currentTarget).getAll('methods')
    try { updatePhase4(entity,action,{ ...refs,...fields,methods });saved(action==='Approve go-live'?'Go-live approved in this browser.':'Changes recorded in this browser.') }
    catch(failure){setError(failure.message)}
  }
  const field = (key,label,value='',required=false,type='text') => <label key={key}>{label}<input name={key} defaultValue={value ?? ''} required={required} type={type} maxLength={240} /></label>
  const select = (key,label,options,value='') => <label key={key}>{label}<select name={key} required defaultValue={value ?? ''}><option value="">Select</option>{options.map(option=><option key={option}>{option}</option>)}</select></label>
  const taxFields = [
    field('trn','TRN',tax.trn),field('tin','TIN',tax.tin),field('registrationType','Registration type',tax.registrationType),
    select('registration','Registration status',['Not Provided','Registered','Not registered','Pending','Not Applicable'],tax.registration),
    field('effectiveFrom','Effective from',tax.effectiveFrom,false,'date'),field('effectiveTo','Effective to',tax.effectiveTo,false,'date'),
  ]
  return <UserDialog title={action} className="phase4-action-dialog" showClose close={close} error={error} label={action==='Approve go-live'?'Confirm go-live':'Save decision'} submit={submit}>
    {tenant && <p><strong>{entityName(tenant)}</strong>{dialog.environment && ' · '+dialog.environment}</p>}
    {action==='Update tax profile' && <div className="tenant-editor-grid">{taxFields}</div>}
    {action==='Review tax evidence' && select('verification','Verification result',verificationStatuses)}
    {action==='Record participant' && <div className="tenant-editor-grid">
      {field('identifier','Assigned participant ID',part.identifier,true)}{field('scheme','Assigned scheme / format',part.scheme,true)}
      {select('registration','Registration review',['Pending','Verified','Rejected'],part.registration)}{select('activation','Activation status',['Pending','Active','Inactive'],part.activation)}
      {field('registeredAt','Registration date',part.registeredAt,false,'date')}{field('accessPoint','Assigned ASP / Access Point',part.accessPoint,true)}
    </div>}
    {action==='Record metadata check' && <div className="tenant-editor-grid">
      {select('smp','SMP lookup status',['Not Checked','Pending','Verified','Failed','Unavailable'],part.smp)}
      {select('expected','Expected participant match',['Not Checked','Confirmed','Mismatch'],part.expected)}
      {field('metadata','Service metadata reference',part.metadata)}{field('documents','Supported document types',part.documents)}{field('processes','Process identifiers',part.processes)}
      {field('endpoint','Endpoint metadata reference',part.endpoint)}{select('endpointStatus','Endpoint status',['Unavailable','Pending','Verified','Failed'],part.endpointStatus)}
      {field('certificate','Certificate reference',part.certificate)}{select('certificateStatus','Certificate status',['Unavailable','Pending','Valid','Invalid','Expired'],part.certificateStatus)}{field('certificateExpiry','Certificate expiry',part.certificateExpiry,false,'date')}
    </div>}
    {action==='Review gate' && <>
      <p><strong>{dialog.gate[1]}</strong> · {dialog.gate[2]}</p>
      {select('status','Decision',gateStatuses,tenant.phase4?.gates?.[refs.gate]?.status ?? 'Not Started')}
      {refs.gate==='integration' && <fieldset className="phase4-methods"><legend>Applicable methods reviewed</legend>{integrationMethods.map(method=><label key={method} className="phase4-check"><input type="checkbox" name="methods" value={method} defaultChecked={tenant.phase4?.gates?.integration?.methods?.includes(method)} />{method}</label>)}</fieldset>}
      {field('requiredAction','Corrective action')}
    </>}
    {action==='Approve go-live' && <>
      <dl className="tenant-facts"><div><dt>Tenant ID</dt><dd>{tenant.id}</dd></div><div><dt>Legal entity ID</dt><dd>{tenant.legalEntityId}</dd></div><div><dt>Participant ID</dt><dd>{production(tenant)?.identifier}</dd></div><div><dt>Passed</dt><dd>{gates.length} required gates</dd></div><div><dt>Pending or failed</dt><dd>0</dd></div><div><dt>Approver</dt><dd>Preview Super Admin</dd></div></dl>
      <label className="phase4-check"><input type="checkbox" name="confirmed" required /> Confirm final go-live approval for this legal entity</label>
    </>}
    {field('evidence','Evidence reference','',true)}
    <label>{action==='Approve go-live'?'Decision reason':'Reason / review comment'}<textarea name="reason" required rows={3} maxLength={500} /></label>
  </UserDialog>
}
