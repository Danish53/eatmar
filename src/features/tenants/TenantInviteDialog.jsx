import { useState } from 'react'
import { usePlatformPolicy } from '../users/platformPolicy.js'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { tenantTypes } from './tenantDirectoryModel.js'
import { isTenantPreview, sendTenantInvite } from './tenantFlowData.js'

export default function TenantInviteDialog({ close, saved, initialType = tenantTypes[0] }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [type, setType] = useState(initialType)
  const { security } = usePlatformPolicy()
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
      <label>Contact person <span aria-hidden="true">*</span><input name="contactName" required maxLength={120} /></label>
      <label>Business email <span aria-hidden="true">*</span><input name="businessEmail" type="email" required maxLength={254} /></label>
      <label>Company name <span aria-hidden="true">*</span><input name="businessName" required maxLength={120} /></label>
      <>
        <label>Tenant type<select name="type" value={type} onChange={(event) => setType(event.target.value)}>{tenantTypes.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="tenant-editor-full">Message (optional)<textarea name="message" rows={3} maxLength={500} /></label>
      </>

    </div>
    <p className="tenant-muted">The business completes appointment in EmaraTax and approves the app. The tenant appears here automatically once the grant is created — the Super Admin does not create tenants. The invitation is valid for {security.inviteHours} {security.inviteHours === 1 ? 'hour' : 'hours'}.</p>
  </UserDialog>
}
