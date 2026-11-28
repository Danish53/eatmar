import { useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { useLocalTenants } from './localTenantState.js'
import { tenantTypes } from './tenantDirectoryModel.js'
import TenantParentFields from './TenantParentFields.jsx'
import { isTenantPreview, sendTenantInvite } from './tenantFlowData.js'

export default function TenantInviteDialog({ close, saved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [type, setType] = useState(tenantTypes[0])
  const [parentId, setParentId] = useState('')
  const rows = useLocalTenants()
  const preview = isTenantPreview()

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    if (!values.businessName || (preview && !values.contactName)) { setError('Enter the required company and contact names.'); return }
    setBusy(true)
    setError('')
    try {
      await sendTenantInvite(values)
      saved(preview ? 'Invitation recorded in this browser.' : 'Invite sent')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <UserDialog title="Send Invite" label="Send Invitation" showClose className="tenant-invite-dialog" busy={busy} error={error} close={close} submit={submit}>
    <div className="tenant-editor-grid">
      {preview && <label>Contact person <span aria-hidden="true">*</span><input name="contactName" required maxLength={120} /></label>}
      <label>Business email <span aria-hidden="true">*</span><input name="businessEmail" type="email" required maxLength={254} /></label>
      <label>Company name <span aria-hidden="true">*</span><input name="businessName" required maxLength={120} /></label>
      {preview && <>
        <label>Tenant type<select name="type" value={type} onChange={(event) => { setType(event.target.value); setParentId('') }}>{tenantTypes.map((value) => <option key={value}>{value}</option>)}</select></label>
        {type === 'Subsidiary' && <TenantParentFields rows={rows} value={parentId} onChange={setParentId} />}
        <label className="tenant-editor-full">Message (optional)<textarea name="message" rows={3} maxLength={500} /></label>
      </>}
      {!preview && <label>Expected TIN<input name="expectedTin" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} /></label>}
    </div>
  </UserDialog>
}
