import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { usePlatformPolicy } from '../users/platformPolicy.js'
import { UserDialog } from '../users/UserAdminControls.jsx'
import '../../styles/tenantDirectory.css'

const steps = [
  ['You send an invite', 'Super Admin sends an invite with only Business name, Business email, and optional Expected TIN. No TRN, no legal details, no password.'],
  ['The business gets an email', 'The business gets an email with a link. The link is valid for {expiry}. If it expires, send the invite again.'],
  ['The business appoints this ASP in EmaraTax', 'The business itself goes to EmaraTax, appoints this ASP, and approves the app. The Super Admin does not do this step.'],
  ['A Grant is created', 'Approval in EmaraTax creates a Grant. The tenant then appears in the Tenants list as "Pending Approval". TIN/TRN come from the EmaraTax record, they are not typed. Participant ID is made automatically as 0235 + TIN.'],
  ['Super Admin approves', 'Super Admin opens Tenant Detail and approves. The tenant becomes "Active" and can send and receive e-invoices.'],
  ['If it goes wrong', 'If the business ignores the invite, Resend Invite or Revoke Invite from the Invited row. If the Grant is revoked, the tenant shows as "Disconnected" and its API stops.'],
]

export default function InviteGuide() {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const close = () => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()) }
  return <>
    <button ref={trigger} type="button" className="tenant-link-button invite-guide-icon" aria-label="How Invite works" title="How Invite works"
      onClick={() => setOpen(true)}><Info size="1em" aria-hidden="true" /></button>
    {open && <InviteGuideDialog close={close} />}
  </>
}

function InviteGuideDialog({ close }) {
  const { security } = usePlatformPolicy()
  const expiry = security.inviteHours + (security.inviteHours === 1 ? ' hour' : ' hours')
  useEffect(() => {
    function escape(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      close()
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [close])
  return createPortal(<UserDialog title="How Invite works" label="Close" showClose hideCancel className="tenant-invite-guide-dialog"
      close={close} submit={(event) => { event.preventDefault(); event.stopPropagation(); close() }}>
      <ol>{steps.map(([title, copy]) => <li key={title}><strong>{title}</strong><p>{copy.replace('{expiry}', expiry)}</p></li>)}</ol>
      <p className="status-warning">In Test environment this is a demo only — no real email goes to a real business, and nothing reaches Peppol or FTA. In Live environment the same steps use the real EmaraTax appointment and Grant.</p>
    </UserDialog>, document.body)
}
