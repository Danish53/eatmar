import { useState } from 'react'
import { usePlatformPolicy } from '../users/platformPolicy.js'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { inviteValidity } from './tenantInvitation.js'
import { isTenantPreview, sendTenantInvite } from './tenantFlowData.js'

export default function TenantInviteDialog({ close, saved }) {
  const [businessName, setBusinessName] = useState('')
  const [businessEmail, setBusinessEmail] = useState('')
  const ready = Boolean(businessName.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail.trim()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const hours = inviteValidity(usePlatformPolicy()) / 3_600_000
  const preview = isTenantPreview()

  async function submit(event) {
    event.preventDefault()
    if (busy || !ready) return
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    if (!values.businessName) { setError('Enter the business name.'); return }
    setBusy(true)
    setError('')
    try {
      await sendTenantInvite({ ...values, firstUserRoles: ['Tenant Admin'] })
      saved(preview ? 'Invitation recorded in this browser.' : 'Invite sent')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <UserDialog title="Send Invite" label="Send Invite" submitDisabled={!ready} showClose className="tenant-invite-dialog" busy={busy} error={error} close={close} submit={submit}>
    <p className="tenant-muted">Invite a business to become a tenant.</p>
    <div className="tenant-editor-grid">
      <label>Business name<input name="businessName" value={businessName} onChange={event => setBusinessName(event.target.value)} required maxLength={120} /></label>
      <label>Business email<input name="businessEmail" type="email" value={businessEmail} onChange={event => setBusinessEmail(event.target.value)} required maxLength={254} /></label>
      <label>Expected TIN (optional)<input name="expectedTin" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} /></label>
    </div>
    <label>Message (optional)<textarea name="message" maxLength={200} rows={2} /></label>
    <p className="tenant-muted">The invited person becomes the company's Tenant Admin — only the Tenant Admin invites the company's other users.</p>
    <p className="tenant-muted">Invite link valid for {hours} {hours === 1 ? 'hour' : 'hours'}.</p>
  </UserDialog>
}
