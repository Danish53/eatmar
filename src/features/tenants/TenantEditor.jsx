import { useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageState } from '../../components/FoundationUI.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import TenantParentFields from './TenantParentFields.jsx'
import { emirates, legalTypes } from './model.js'
import { savePreviewTenant, tenantBase, useLocalTenants } from './localTenantState.js'
import { companyName, companyType, tenantTypes } from './tenantDirectoryModel.js'
import { isTenantPreview } from './tenantFlowData.js'
import '../../styles/tenants.css'
import '../../styles/tenantDirectory.css'

export default function TenantEditor() {
  const { tenantId } = useParams()
  const [params] = useSearchParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const back = state?.returnTo ?? (tenantId ? tenantBase + '/' + encodeURIComponent(tenantId) : tenantBase)
  return <TenantEditorDialog tenantId={tenantId} parentId={params.get('parent')} close={() => navigate(back, { replace: true })} saved={(message) => navigate(back, { replace: true, state: { notice: message } })} />
}

export function TenantEditorDialog({ tenantId, parentId, close, saved }) {
  const rows = useLocalTenants()
  const tenant = rows.find(({ id }) => id === tenantId)
  if (!isTenantPreview() || (tenantId && (!tenant || tenant.status === 'Archived' || tenant.grant?.status === 'Revoked'))) {
    return <PageState type="error" message="Tenant editing is unavailable for this record." />
  }
  return <EditorForm key={tenantId ?? 'new'} rows={rows} tenant={tenant} parentId={parentId} close={close} saved={saved} />
}

function EditorForm({ rows, tenant, parentId, close, saved }) {
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(() => ({
    ...tenant?.profile, type: tenant ? companyType(tenant) : parentId ? 'Subsidiary' : 'Parent Company',
    parentId: tenant?.parentId ?? parentId ?? '', name: tenant ? companyName(tenant) : '',
    licence: tenant?.profile?.licence ?? tenant?.licence, email: tenant?.profile?.email ?? tenant?.contactEmail ?? tenant?.email,
    emirate: tenant?.emirate, legalId: tenant?.profile?.legalId ?? tenant?.legalId, legalType: tenant?.profile?.legalType ?? tenant?.legalType,
    trn: tenant?.trn, tin: tenant?.tin, vatEffective: tenant?.vatEffective, groupName: tenant?.vatGroup?.name,
    vat: tenant?.vatRegistered == null ? '' : tenant.vatRegistered ? 'yes' : 'no',
  }))
  const locked = tenant && ['Active', 'Suspended'].includes(tenant.status)
  const parent = rows.find(({ id }) => id === draft.parentId)

  function set(key, value) {
    setDraft((current) => ({ ...current, [key]: value, ...(key === 'type' && value !== 'Subsidiary' ? { parentId: '' } : {}) }))
    setError('')
  }

  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]))
    try {
      savePreviewTenant(values, tenant?.id)
      saved(tenant ? 'Tenant changes saved in this browser.' : 'Tenant added in this browser.')
    } catch (failure) { setError(failure.message) }
  }

  const mark = (required) => required && <span aria-hidden="true"> *</span>
  const field = (key, label, type = 'text', required = false, readOnly = false) => <label>{label}{mark(required)}
    <input name={key} type={type} value={draft[key] ?? ''} onChange={(event) => set(key, event.target.value)} maxLength={254} required={required} readOnly={readOnly} />
  </label>
  const select = (key, label, options, required = false, disabled = false) => <label>{label}{mark(required)}
    <select name={key} value={draft[key] ?? ''} onChange={(event) => set(key, event.target.value)} required={required} disabled={disabled}>
      <option value="">{key === 'vat' ? 'Not Provided' : 'Select ' + label.toLowerCase()}</option>
      {options.map((option) => {
        const [value, name] = Array.isArray(option) ? option : [option, option]
        return <option key={value} value={value}>{name}</option>
      })}
    </select>
  </label>
  const country = (label) => <label>{label}<input readOnly value="United Arab Emirates" /></label>
  return <UserDialog title={tenant ? 'Edit Tenant' : 'Add Tenant'} showClose className="tenant-editor-dialog"
    label={tenant ? 'Save Changes' : 'Create Tenant'} error={error} close={close} submit={submit}>
    <section className="tenant-editor-section"><h3>Tenant information</h3><div className="tenant-editor-grid">
      {tenant && <label>Tenant ID<input readOnly value={tenant.id} /></label>}
      {select('type', 'Tenant type', tenantTypes, true, Boolean(tenant))}
      {field('name', 'Registered company name', 'text', true, locked)}
      {field('tradeName', 'Trading name')}
      {country('Country of registration')}
      {select('legalType', 'Legal entity type', legalTypes, !tenant, Boolean(locked))}
      {draft.type === 'Subsidiary' && (tenant ? <label>Parent company<input readOnly value={parent ? companyName(parent) : 'Unavailable'} /></label> :
        <TenantParentFields rows={rows} value={draft.parentId} onChange={(value) => set('parentId', value)} />)}
    </div></section>
    <section className="tenant-editor-section"><h3>Registration information</h3><div className="tenant-editor-grid">
      {field('legalId', 'Registration number', 'text', !tenant, locked)}{field('licence', 'Trade licence number')}
      {field('registeredAt', 'Registration date', 'date')}{field('website', 'Website', 'url')}
    </div></section>
    <section className="tenant-editor-section"><h3>Contact information</h3><div className="tenant-editor-grid">
      {field('contactName', 'Primary contact', 'text', !tenant)}{field('email', 'Business email', 'email', !tenant)}
      {field('phone', 'Business phone', 'tel')}{field('city', 'City')}{select('emirate', 'Emirate', emirates)}{country('Country')}
      {field('address', 'Business address')}{field('postalCode', 'Postal code')}
    </div></section>
    <section className="tenant-editor-section"><h3>Tax information</h3><div className="tenant-editor-grid">
      {field('trn', 'TRN', 'text', draft.vat === 'yes', locked)}{field('tin', 'TIN', 'text', false, locked)}
      {select('vat', 'VAT registration status', [['yes', 'Registered'], ['no', 'Not Applicable']], false, Boolean(locked))}
      {field('vatEffective', 'VAT effective date', 'date', false, locked)}{field('groupName', 'FTA Tax Group reference', 'text', false, locked)}
      <label>Tax verification<input readOnly value={locked && tenant.taxVerification ? tenant.taxVerification : draft.trn || draft.tin || draft.groupName ? 'Pending Verification' : draft.vat === 'no' ? 'Not Applicable' : 'Not Provided'} /></label>
    </div></section>
  </UserDialog>
}
