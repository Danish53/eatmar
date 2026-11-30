import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageState } from '../../components/FoundationUI.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { emirates } from './model.js'
import { savePreviewTenant, tenantBase, useLocalTenants } from './localTenantState.js'
import { canEditTenant } from './tenantDirectoryModel.js'
import { isTenantPreview } from './tenantFlowData.js'
import '../../styles/tenants.css'
import '../../styles/tenantDirectory.css'

export default function TenantEditor() {
  const { tenantId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const back = state?.returnTo ?? (tenantId ? tenantBase + '/' + encodeURIComponent(tenantId) : tenantBase)
  return <TenantEditorDialog tenantId={tenantId} close={() => navigate(back, { replace: true })} saved={(message) => navigate(back, { replace: true, state: { notice: message } })} />
}

export function TenantEditorDialog({ tenantId, close, saved }) {
  const rows = useLocalTenants()
  const tenant = rows.find(({ id }) => id === tenantId)
  if (!isTenantPreview() || !canEditTenant(tenant, true)) {
    return <PageState type="error" message="Tenant editing is unavailable for this record." />
  }
  return <EditorForm key={tenantId} tenant={tenant} close={close} saved={saved} />
}

function EditorForm({ tenant, close, saved }) {
  const [error, setError] = useState('')
  const profile = tenant.profile ?? {}
  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    try {
      savePreviewTenant(values, tenant.id)
      saved('Tenant changes saved in this browser.')
    } catch (failure) { setError(failure.message) }
  }
  const fields = [
    ['tradeName', 'Trading name'], ['licence', 'Trade licence'], ['registeredAt', 'Registration date', 'date'],
    ['website', 'Website', 'url'], ['contactName', 'Primary contact'], ['email', 'Business email', 'email'],
    ['phone', 'Business phone', 'tel'], ['city', 'City'], ['emirate', 'Emirate'], ['address', 'Business address'], ['postalCode', 'Postal code'],
  ]
  return <UserDialog title="Edit Tenant" showClose className="tenant-editor-dialog" label="Save Changes" error={error} close={close} submit={submit}>
    <div className="tenant-editor-grid">{fields.map(([key, label, type = 'text']) => {
      const value = profile[key] ?? (key === 'email' ? tenant.contactEmail ?? tenant.email : tenant[key]) ?? ''
      return <label key={key}>{label}{key === 'emirate' ?
        <select name={key} defaultValue={value}><option value="">Select emirate</option>{emirates.map((item) => <option key={item}>{item}</option>)}</select> :
        <input name={key} type={type} defaultValue={type === 'date' ? String(value).slice(0, 10) : value} maxLength={254} />}</label>
    })}</div>
  </UserDialog>
}
