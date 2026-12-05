import { useId, useState } from 'react'
import { EllipsisVertical } from 'lucide-react'
import { Link } from 'react-router-dom'
import { readManagedAccount } from '../users/api.js'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { companyName } from './tenantDirectoryModel.js'
import { tenantAction, tenantIdOf } from './tenantFlowData.js'
import { invitationWindow, isProspect, resendWaitMessage } from './tenantInvitation.js'
import TenantResendInvite from './TenantResendInvite.jsx'

export function TenantRowMenu({ row, href, state, targets = [], onStatus, onInvite, mayInvite, now }) {
  const id = useId()
  const invite = invitationWindow(row, now)
  const invited = row.status === 'Invited'
  const actions = []
  if (invited && mayInvite) {
    if (invite.replaceable && !invite.cooling) actions.push(['Resend Invite', () => onInvite('resend')])
    if (!invite.revoked) actions.push(['Revoke Invite', () => onInvite('revoke-invite')])
    if (isProspect(row)) actions.push(['Delete Invite', () => onInvite('delete-invite')])
  } else if (!invited && targets.length && onStatus) {
    actions.push(['Change Status', () => onStatus()])
    if (row.status === 'Active' && targets.includes('Suspended')) actions.push(['Suspend', () => onStatus('Suspended')])
    if (row.status === 'Suspended' && targets.includes('Active')) actions.push(['Reactivate', () => onStatus('Active')])
  }

  function position(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const menu = document.getElementById(id)
    const height = (actions.length + 1) * 34 + 10
    menu.style.setProperty('--menu-top', Math.max(4, rect.bottom + height > innerHeight ? rect.top - height - 4 : rect.bottom + 4) + 'px')
    menu.style.setProperty('--menu-right', Math.max(6, innerWidth - rect.right) + 'px')
  }
  function hide() { document.getElementById(id)?.hidePopover() }

  return <div className="tenant-invite-actions">
    <button type="button" className="tenant-row-menu-button" aria-label={'More actions for ' + companyName(row)} popoverTarget={id} onClick={position}>
      <EllipsisVertical size={16} aria-hidden="true" />
    </button>
    <div id={id} popover="auto" className="tenant-row-menu phase-tenant-menu tenant-invite-menu">
      <Link to={href} state={state} onClick={hide}>View</Link>
      {actions.map(([label, action]) => <button type="button" key={label} onClick={() => { hide(); action() }}>{label}</button>)}
      {invited && mayInvite && invite.replaceable && invite.cooling && <small className="tenant-muted">{resendWaitMessage}</small>}
    </div>
  </div>
}

export function TenantInviteActionDialog({ type, row, close, saved }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (type === 'resend') return <TenantResendInvite row={row} close={close} saved={saved} />
  const deleting = type === 'delete-invite'
  const label = deleting ? 'Delete Invite' : 'Revoke Invite'
  const business = companyName(row) + ' (' + (row.invitation?.email ?? row.contactEmail ?? row.email ?? '—') + ')'
  async function submit(event) {
    event.preventDefault()
    if (busy || deleting && !reason.trim()) return
    setBusy(true)
    setError('')
    try {
      await tenantAction(tenantIdOf(row), type, { reason: reason.trim(), actor: readManagedAccount()?.name ?? 'Preview Super Admin' })
      saved(deleting ? 'Prospect deleted.' : 'Invite revoked.')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <UserDialog title={label} label={label} className="tenant-resend-dialog tenant-danger-confirm" showClose close={close}
    submit={submit} submitDisabled={deleting && !reason.trim()} busy={busy} error={error}>
    {deleting ? <><p>Delete the prospect {business}? This removes the Invited row completely. This cannot be undone. Only a prospect can be deleted — an Active tenant can never be deleted.</p>
      <label>Reason<textarea required maxLength={500} rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label></>
      : <p>The invite link for {business} will stop working at once. The prospect row stays — you can resend a new link any time.</p>}
  </UserDialog>
}

