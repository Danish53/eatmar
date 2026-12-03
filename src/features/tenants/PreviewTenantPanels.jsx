import { useState } from 'react'
import DataTable from '../../components/DataTable.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { changeLocalTenant } from './localTenantState.js'
import { formatTenantDate, emirates } from './model.js'
import { fileLimit } from './onboardingApplicationModel.js'
import TenantPill from './TenantPill.jsx'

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
    const data = { ...dialog.branch, ...values, status: dialog.branch.status ?? 'Active', branchId: dialog.branch.id }
    delete data.id
    try {
      changeLocalTenant(tenant.id, dialog.action === 'delete' ? 'delete-branch' : 'save-branch', data)
      setDialog(null)
      setNotice('Branch ' + (({ add: 'added', delete: 'removed', edit: 'updated' })[dialog.action]) + ' in this browser.')
    } catch (failure) { setError(failure.message) }
  }

  const hasInvoices = (branch) => (tenant.invoiceRecords ?? []).some((row) => row.branchId === branch.id || row.unitId === branch.id || row.branch === branch.name)
  const columns = [
    { id: 'name', label: 'Branch name' }, { id: 'code', label: 'Code' }, { id: 'address', label: 'Address', render: (row) => text(row.address ?? row.location) },
    { id: 'city', label: 'City' }, { id: 'emirate', label: 'Emirate' }, { id: 'contact', label: 'Contact person' }, { id: 'phone', label: 'Contact number' },
    { id: 'status', label: 'Status', render: (row) => <TenantPill value={row.status ?? 'Active'} /> },
    { id: 'actions', label: 'Actions', render: (row) => <div className="tenant-actions">{[['view', 'View'], ['edit', 'Edit'], ['delete', 'Delete']].filter(([action]) => action === 'view' || editable).map(([action, label]) => <button className="tenant-link-button" key={action} type="button" disabled={action === 'delete' && hasInvoices(row)} title={action === 'delete' && hasInvoices(row) ? 'Cannot delete — invoices exist for this branch' : undefined} onClick={() => open(action, row)}>{label}</button>)}</div> },
  ]
  const fields = [['name', 'Branch name', 'text', true], ['code', 'Code'], ['address', 'Address', 'text', true], ['city', 'City', 'text', true], ['contact', 'Contact person'], ['phone', 'Contact number', 'tel']]
  const branch = dialog?.branch
  return <>
    <p className="tenant-muted">Branch — uses parent Participant ID</p>
    <div className="phase-tenant-toolbar">{editable && <button type="button" className="tenant-secondary" onClick={() => open('add')}>Add Branch</button>}</div>
    {notice && <p className="company-success" role="status">{notice}</p>}
    <DataTable className="tenant-table phase-tenant-table" columns={columns} rows={branches} label="Branches" emptyMessage="No branches are recorded for this legal entity." />
    {dialog && <UserDialog title={{ add: 'Add Branch', edit: 'Edit Branch', delete: 'Delete Branch', view: branch.name }[dialog.action]} close={() => setDialog(null)} error={error} label={dialog.action === 'view' ? 'Done' : dialog.action === 'delete' ? 'Delete Branch' : 'Save branch'} submit={dialog.action === 'view' ? (event) => { event.preventDefault(); setDialog(null) } : save}>
      {dialog.action === 'view' ? <TenantFacts values={[...fields.map(([key, label]) => [label, branch[key] ?? (key === 'address' ? branch.location : undefined)]), ['Emirate', branch.emirate], ['Status', branch.status ?? 'Active']]} />
        : <div className="user-admin-grid">
          {dialog.action === 'delete' ? <><p>Remove {branch.name}?</p><label>Reason<textarea name="reason" required maxLength={500} /></label></> : <>
            {fields.map(([key, label, type = 'text', required]) => <label key={key}>{label}<input name={key} type={type} required={required} readOnly={dialog.action === 'edit' && key === 'code'} maxLength={240} defaultValue={branch[key] ?? (key === 'address' ? branch.location : '')} /></label>)}
            <label>Emirate<select name="emirate" required defaultValue={branch.emirate ?? ''}><option value="">Select emirate</option>{emirates.map((name) => <option key={name}>{name}</option>)}</select></label>
            <p>A branch uses the parent's Participant ID. No separate TIN, no separate Peppol ID, no separate tenant.</p>
          </>}
        </div>}
    </UserDialog>}
  </>
}

export default function PreviewTenantPanels({ tab, tenant, editable }) {
  const [document, setDocument] = useState(null)
  const [error, setError] = useState('')
  function recordDocument(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > fileLimit) {
      setError('Select a PDF, PNG or JPEG file up to 10 MB.'); return
    }
    try {
      changeLocalTenant(tenant.id, 'record-document', { name: file.name, type: file.type, size: file.size })
      setError('')
    } catch (failure) { setError(failure.message) }
  }
  switch (tab) {
    case 'branches': return <Branches tenant={tenant} editable={editable} />
    case 'documents': return <>
      {editable && <label>Add document <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={recordDocument} /><small>Test environment saves file names and metadata in this browser.</small></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <DataTable className="tenant-table phase-tenant-table" rows={tenant.documents ?? []} label="Tenant documents" emptyMessage="No documents have been uploaded for this tenant." columns={[
      { id: 'name', label: 'Document' }, { id: 'type', label: 'Type' }, { id: 'uploaded', label: 'Uploaded', render: (row) => formatTenantDate(row.uploaded) },
      { id: 'verification', label: 'Verification' }, { id: 'expiry', label: 'Expiry', render: (row) => row.expiry ? formatTenantDate(row.expiry) : 'No expiry' },
      { id: 'actions', label: 'Actions', render: (row) => <button type="button" className="tenant-link-button" onClick={() => setDocument(row)}>View details</button> },
    ]} />
      {document && <UserDialog title="Document details" label="Done" showClose close={() => setDocument(null)} submit={(event) => { event.preventDefault(); setDocument(null) }}>
        <TenantFacts values={[[ 'Name', document.name], ['Type', document.type], ['Uploaded', formatTenantDate(document.uploaded)], ['Verification', document.verification], ['Expiry', document.expiry ? formatTenantDate(document.expiry) : 'No expiry'], ['File', 'Unavailable']]} />
      </UserDialog>}
    </>
    default: return null
  }
}
