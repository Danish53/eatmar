import { useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { PageState } from '../../components/FoundationUI.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { changeLocalTenant, tenantBase } from './localTenantState.js'
import { formatTenantDate, emirates } from './model.js'
import { companyName, companyType, eligibleParents, onboardingLabel } from './tenantDirectoryModel.js'
import { tenantDisplayStatus } from './tenantFlowData.js'
import TenantPill from './TenantPill.jsx'

const pathFor = (tenant) => tenantBase + '/' + encodeURIComponent(tenant.id)
const text = (value) => value || '—'
export function TenantFacts({ values }) {
  return <dl className="tenant-facts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
}

function Branches({ tenant, editable }) {
  const [dialog, setDialog] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const branches = (tenant.branches ?? []).map((branch, index) => ({ ...branch, id: branch.id ?? 'legacy-branch-' + index }))
  function open(action, branch = {}) { setError(''); setDialog({ action, branch }) }
  function save(event) {
    event.preventDefault()
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    const data = { ...dialog.branch, ...values, country: 'AE', branchId: dialog.branch.id }
    delete data.id
    try {
      changeLocalTenant(tenant.id, 'save-branch', data)
      setDialog(null)
      setNotice('Branch ' + (dialog.action === 'add' ? 'added' : 'updated') + ' in this browser.')
    } catch (failure) { setError(failure.message) }
  }

  const columns = [
    { id: 'name', label: 'Branch name' }, { id: 'code', label: 'Code' }, { id: 'address', label: 'Address', render: (row) => text(row.address ?? row.location) },
    { id: 'city', label: 'City' }, { id: 'emirate', label: 'Emirate' }, { id: 'contact', label: 'Contact person' }, { id: 'phone', label: 'Contact number' },
    { id: 'status', label: 'Status', render: (row) => <TenantPill value={row.status ?? 'Active'} /> },
    { id: 'actions', label: 'Actions', render: (row) => <div className="tenant-actions">{[['view', 'View'], ['edit', 'Edit'], ['status', 'Change status']].filter(([action]) => action === 'view' || editable).map(([action, label]) => <button className="tenant-link-button" key={action} type="button" onClick={() => open(action, row)}>{label}</button>)}</div> },
  ]
  const fields = [['name', 'Branch name', 'text', true], ['code', 'Branch code'], ['address', 'Address', 'text', true], ['city', 'City', 'text', true], ['contact', 'Contact person'], ['email', 'Contact email', 'email'], ['phone', 'Contact phone', 'tel']]
  const branch = dialog?.branch
  return <>
    <div className="phase-tenant-toolbar">{editable && <button type="button" className="tenant-secondary" onClick={() => open('add')}>Add Branch</button>}</div>
    {notice && <p className="company-success" role="status">{notice}</p>}
    <DataTable className="tenant-table phase-tenant-table" columns={columns} rows={branches} label="Branches" emptyMessage="No branches are recorded for this legal entity." />
    {dialog && <UserDialog title={{ add: 'Add Branch', edit: 'Edit Branch', status: 'Change Branch Status', view: branch.name }[dialog.action]} close={() => setDialog(null)} error={error} label={dialog.action === 'view' ? 'Done' : 'Save branch'} submit={dialog.action === 'view' ? (event) => { event.preventDefault(); setDialog(null) } : save}>
      {dialog.action === 'view' ? <TenantFacts values={[...fields.map(([key, label]) => [label, branch[key] ?? (key === 'address' ? branch.location : undefined)]), ['Emirate', branch.emirate], ['Country', 'United Arab Emirates'], ['Status', branch.status ?? 'Active']]} />
        : <div className="user-admin-grid">
          {dialog.action === 'status' ? <p>{branch.name}</p> : <>
            {fields.map(([key, label, type = 'text', required]) => <label key={key}>{label}<input name={key} type={type} required={required} maxLength={240} defaultValue={branch[key] ?? (key === 'address' ? branch.location : '')} /></label>)}
            <label>Emirate<select name="emirate" required defaultValue={branch.emirate ?? ''}><option value="">Select emirate</option>{emirates.map((name) => <option key={name}>{name}</option>)}</select></label>
            <label>Country<input value="United Arab Emirates" readOnly /></label>
          </>}
          <label>Operational status<select name="status" defaultValue={branch.status ?? 'Active'}><option>Active</option><option>Inactive</option></select></label>
        </div>}
    </UserDialog>}
  </>
}

export default function PreviewTenantPanels({ tab, tenant, records, editable, listUrl, addSubsidiary }) {
  const [document, setDocument] = useState(null)
  const parent = records.find(({ id }) => id === tenant.parentId)
  const subsidiaries = records.filter((row) => row.parentId === tenant.id && companyType(row) === 'Subsidiary')
  const company = tenant.profile ?? {}
  const parentLink = parent && <Link to={pathFor(parent)} state={{ listUrl }}>{companyName(parent)}</Link>
  switch (tab) {
    case 'overview': return <><TenantFacts values={[
      ['Tenant ID', tenant.id], ['Registered company name', companyName(tenant)], ['Trading name', company.tradeName], ['Tenant type', companyType(tenant)], ['Country', 'United Arab Emirates'],
      ['Parent company', parentLink], ['Tenant status', <TenantPill value={tenantDisplayStatus(tenant)} />], ['Onboarding', onboardingLabel(tenant)],
      ['Created', formatTenantDate(tenant.joinedAt)], ['Last updated', formatTenantDate(tenant.updatedAt)],
      ['Registration number', company.legalId ?? tenant.legalId], ['TRN', tenant.trn || undefined],
    ]} />{typeof tenant.onboardingProgress === 'number' && <label className="super-tenant-progress">Onboarding progress <progress max={100} value={tenant.onboardingProgress} /></label>}</>
    case 'company': return <TenantFacts values={[
      ['Registered name', companyName(tenant)], ['Trading name', company.tradeName], ['Registration number', company.legalId ?? tenant.legalId],
      ['Legal entity type', company.legalType ?? tenant.legalType], ['Trade licence', company.licence ?? tenant.licence], ['Registration date', formatTenantDate(company.registeredAt)],
      ['Website', company.website], ['Primary contact', company.contactName], ['Business email', company.email ?? tenant.email], ['Phone', company.phone],
      ['Address', company.address], ['City', company.city], ['Emirate', tenant.emirate], ['Country', 'United Arab Emirates'], ['Postal code', company.postalCode],
    ]} />
    case 'legal-tax': return <TenantFacts values={[
      ['TRN', tenant.trn || 'Not Provided'], ['TIN', tenant.tin || 'Not Provided'], ['VAT registration', tenant.vatRegistered == null ? 'Not Provided' : tenant.vatRegistered ? 'Registered' : 'Not Applicable'],
      ['VAT effective date', formatTenantDate(tenant.vatEffective)], ['FTA Tax Group reference', tenant.vatGroup?.name || 'Not Provided'],
      ['Verification', tenant.taxVerification ?? (tenant.trn || tenant.tin ? 'Pending Verification' : 'Not Provided')],
    ]} />
    case 'structure': return <>
      <div className="phase-tenant-toolbar">
        {editable && eligibleParents(records).some(({ id }) => id === tenant.id) && <button type="button" className="tenant-secondary" onClick={addSubsidiary}>Add Subsidiary</button>}
      </div>
      <ul className="phase-tenant-tree"><li>{parentLink ?? (companyType(tenant) === 'Subsidiary' ? 'Parent company unavailable' : companyName(tenant))}<small>{parent?.id ?? (companyType(tenant) === 'Parent Company' ? tenant.id : '')}</small>
        {(companyType(tenant) === 'Subsidiary' || subsidiaries.length > 0) && <ul>{(companyType(tenant) === 'Subsidiary' ? [tenant] : subsidiaries).map((row) => <li key={row.id}>
          {row.id === tenant.id ? companyName(row) : <Link to={pathFor(row)} state={{ listUrl }}>{companyName(row)}</Link>} <TenantPill value={tenantDisplayStatus(row)} /><small>{row.id}</small>
        </li>)}</ul>}
      </li></ul>
      {companyType(tenant) === 'Parent Company' && !subsidiaries.length && <PageState message="This company has no subsidiaries." />}
    </>
    case 'branches': return <Branches tenant={tenant} editable={editable} />
    case 'peppol': return <TenantFacts values={[
      ['Participant ID', tenant.participantId ?? tenant.participant ?? 'Not Configured'], ['Participant scheme', (tenant.participantId ?? tenant.participant)?.split(':')[0] || 'Data Not Available'],
      ['SMP / service metadata', tenant.smp?.status ?? 'Data Not Available'], ['Access Point status', 'Data Not Available'], ['E-invoicing readiness', 'Data Not Available'],
      ['Document and process capabilities', 'Data Not Available'],
    ]} />
    case 'documents': return <><DataTable className="tenant-table phase-tenant-table" rows={tenant.documents ?? []} label="Tenant documents" emptyMessage="No document metadata has been recorded." columns={[
      { id: 'name', label: 'Document' }, { id: 'type', label: 'Type' }, { id: 'uploaded', label: 'Uploaded', render: (row) => formatTenantDate(row.uploaded) },
      { id: 'verification', label: 'Verification' }, { id: 'expiry', label: 'Expiry', render: (row) => formatTenantDate(row.expiry) },
      { id: 'actions', label: 'Actions', render: (row) => <button type="button" className="tenant-link-button" onClick={() => setDocument(row)}>View details</button> },
    ]} />
      {document && <UserDialog title="Document details" label="Done" showClose close={() => setDocument(null)} submit={(event) => { event.preventDefault(); setDocument(null) }}>
        <TenantFacts values={[[ 'Name', document.name], ['Type', document.type], ['Uploaded', formatTenantDate(document.uploaded)], ['Verification', document.verification], ['Expiry', formatTenantDate(document.expiry)], ['File', 'Unavailable']]} />
      </UserDialog>}
    </>
    case 'activity': return <>
      {tenant.audit?.length ? <ol className="phase-tenant-timeline">{[...tenant.audit].sort((a, b) => String(b.at).localeCompare(String(a.at))).map((event) => <li key={event.id}>
        <div><strong>{event.action}</strong><p>{event.actor} · {event.at && new Date(event.at).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}</p></div>
        {(event.reason || typeof event.after === 'string') && <p>{[typeof event.after === 'string' && event.after, event.reason].filter(Boolean).join(' · ')}</p>}
      </li>)}</ol> : <PageState message="No activity has been recorded." />}
    </>
    default: return null
  }
}
