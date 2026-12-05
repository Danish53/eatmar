import { useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { auditTime } from '../users/auditModel.js'
import { usePlatformPolicy } from '../users/platformPolicy.js'
import { readManagedAccount } from '../users/api.js'
import { companyName } from './tenantDirectoryModel.js'
import { tenantAction, tenantIdOf } from './tenantFlowData.js'
import { invitationWindow, resendWaitMessage, useInviteClock, inviteValidity } from './tenantInvitation.js'

export default function TenantResendInvite({ row, close, saved }) {
  const now = useInviteClock()
  const policy = usePlatformPolicy()
  const hours = inviteValidity(policy) / 3_600_000
  const validity = hours + (hours === 1 ? ' hour' : ' hours')
  const { sent, expires, expired, revoked, replaceable, cooling } = invitationWindow(row, now)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const email = row.invitation?.email ?? row.contactEmail ?? row.email
  async function submit(event) {
    event.preventDefault()
    if (busy || cooling || !replaceable) return
    setBusy(true)
    setError('')
    try {
      await tenantAction(tenantIdOf(row), 'resend', { actor: readManagedAccount()?.name ?? 'Preview Super Admin' })
      saved('New invitation link issued.')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  const previous = expired && !revoked ? expires : sent
  return <UserDialog title="Resend Invite" label="Resend Invite" showClose close={close} submit={submit}
    className="tenant-resend-dialog" error={error} busy={busy} submitDisabled={cooling || !replaceable}>
    <dl className="tenant-facts"><div><dt>Business name</dt><dd>{companyName(row)}</dd></div><div><dt>Business email</dt><dd>{email ?? '—'}</dd></div></dl>
    <p>Previous link {revoked ? 'revoked · sent' : expired ? 'expired' : 'sent'}{Number.isFinite(previous) ? ' at ' + auditTime(new Date(previous).toISOString()) : ''}</p>
    <p>New link valid for {validity} from now.</p>
    <p className="tenant-muted">You can resend again after 15 minutes.</p>
    {cooling && <p className="status-warning" role="status">{resendWaitMessage}</p>}
  </UserDialog>
}

