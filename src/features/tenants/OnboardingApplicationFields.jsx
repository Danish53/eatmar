import { useState } from 'react'
import { documentTypes, fileLimit } from './onboardingApplicationModel.js'
import { emirates, legalTypes } from './model.js'
import TenantParentFields from './TenantParentFields.jsx'

export const companyFields = [['name','Registered legal name',true], ['tradeName','Trading name'], ['legalType','Legal entity type',true,legalTypes], ['legalId','Registration number',true], ['licence','Trade licence number'], ['registeredAt','Registration date',false,'date'], ['website','Website',false,'url'], ['address','Business address',true], ['city','City',true], ['emirate','Emirate',true,emirates], ['postalCode','Postal code']]
export const taxFields = [['vat','VAT registration',true,['Registered','Not Registered','Pending Registration','Not Applicable']], ['trn','TRN'], ['tin','TIN'], ['vatEffective','VAT effective date',false,'date'], ['groupName','FTA Tax Group reference']]
export const networkFields = [['readiness','Registration status',true,['Not Registered','Registration Required','Pending','Configured']], ['participant','Existing Participant ID'], ['scheme','Participant scheme'], ['provider','ASP / Access Point'], ['integration','Preferred integration'], ['erp','ERP']]
export const adminFields = [['name','Full name',true], ['email','Business email',true,'email'], ['phone','Contact number',true,'tel'], ['designation','Designation']]
const branchFields = [['name','Branch name',true], ['code','Branch code'], ['address','Address',true], ['city','City',true], ['emirate','Emirate',true,emirates], ['contact','Contact person'], ['email','Contact email',false,'email'], ['phone','Contact phone',false,'tel']]
export const schema = { company: companyFields, tax: taxFields, network: networkFields, admin: adminFields }

function Fields({ fields, value, update }) {
  return fields.map(([key,label,required,kind]) => <label key={key}>{label}{required && ' *'}
    {Array.isArray(kind) ? <select required={required} value={value[key] ?? ''} onChange={(event) => update(key,event.target.value)}><option value="">Select</option>{kind.map((item) => <option key={item}>{item}</option>)}</select> :
      <input required={required} type={kind ?? 'text'} value={value[key] ?? ''} maxLength={260} onChange={(event) => update(key,event.target.value)} />}
  </label>)
}

export default function OnboardingApplicationFields({ section, draft, update, tenants, tenant, allowedDocuments }) {
  const [error,setError] = useState('')
  const value = draft[section] ?? {}
  const set = (key,next) => update(section,{ ...value,[key]:next })
  const companyType = value.type ?? 'Parent Company'
  if (section === 'documents') return <div className="onboarding-documents">
    {documentTypes.filter(([id]) => !allowedDocuments || allowedDocuments.has(id)).map(([id,label,required]) => {
      const doc = value[id]
      return <section key={id} className="onboarding-document">
        <div><strong>{label}</strong><small>{required(draft) ? 'Required' : 'Optional'} · {doc?.status ?? 'Not Uploaded'}</small>{doc && <small>{doc.fileName} · {Math.ceil(doc.size / 1024)} KB{doc.reason && ' · ' + doc.reason}</small>}</div>
        <label>{doc ? 'Replace file' : 'Select file'}<input type="file" aria-label={label} accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => {
          const file = event.target.files[0]
          if (!file) return
          if (!['application/pdf','image/png','image/jpeg'].includes(file.type) || !file.size || file.size > fileLimit) { setError('Select a PDF, PNG or JPEG file up to 10 MB.'); event.target.value = ''; return }
          setError('')
          set(id,{ id, name: label, type: label, fileName:file.name, size:file.size, uploaded:new Date().toISOString(), status:'Uploaded', verification:'Uploaded' })
        }} /></label>
        {doc && <button type="button" className="tenant-secondary" onClick={() => update(section,Object.fromEntries(Object.entries(value).filter(([key]) => key !== id)))}>Remove</button>}
      </section>
    })}
    {error && <p role="alert" className="form-error">{error}</p>}
    <small>Preview saves file names and metadata locally.</small>
  </div>
  if (section === 'structure') {
    const branches = value.branches ?? []
    return <>
      <div className="tenant-editor-grid">{draft.company?.type === 'Subsidiary' ? <label>Parent tenant ID<input readOnly value={draft.company.parentId ?? ''} /></label> : <label>Subsidiary information<input value={value.subsidiaries ?? ''} onChange={(event) => set('subsidiaries',event.target.value)} /></label>}</div>
      {branches.map((branch,index) => <section key={branch.id} className="onboarding-document">
        <div className="tenant-editor-grid"><Fields fields={branchFields} value={branch} update={(key,next) => set('branches',branches.map((row) => row.id === branch.id ? { ...row,[key]:next } : row))} /></div>
        <button type="button" className="tenant-secondary" onClick={() => set('branches',branches.filter((row) => row.id !== branch.id))}>Remove branch {index+1}</button>
      </section>)}
      <button type="button" className="tenant-secondary" onClick={() => set('branches',[...branches,{ id:crypto.randomUUID(), country:'AE',status:'Active' }])}>Add branch</button>
    </>
  }
  return <div className="tenant-editor-grid">
    {section === 'company' && <>
      <label>Tenant type<select value={companyType} disabled={Boolean(tenant.type)} onChange={(event) => update(section,{...value,type:event.target.value,parentId:''})}><option>Parent Company</option><option>Subsidiary</option></select></label>
      <label>Country of registration<input readOnly value="United Arab Emirates" /></label>
      {companyType === 'Subsidiary' && (tenant.type ? <label>Parent company<input readOnly value={tenants.find((row) => row.id === value.parentId)?.name ?? 'Unavailable'} /></label> :
        <TenantParentFields rows={tenants.filter((row) => row.id !== tenant.id)} value={value.parentId ?? ''} onChange={(id) => set('parentId',id)} />)}
    </>}
    <Fields fields={schema[section]} value={value} update={set} />
  </div>
}
