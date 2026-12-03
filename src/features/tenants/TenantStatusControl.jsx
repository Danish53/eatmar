import { useId, useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { Ellipsis, RefreshCw } from 'lucide-react'
import { companyName } from './tenantDirectoryModel.js'
import { tenantAction, tenantDisplayStatus, tenantIdOf } from './tenantFlowData.js'
import TenantPill from './TenantPill.jsx'

function positionTenantMenu(event, id, count) {
  const trigger = event.currentTarget.getBoundingClientRect()
  const menu = document.getElementById(id)
  const height = Math.min(10 + count * 32, Math.max(0, innerHeight - 16))
  menu.style.setProperty('--menu-top', Math.max(4, trigger.bottom + height + 8 > innerHeight ? trigger.top - height - 4 : trigger.bottom + 4) + 'px')
  menu.style.setProperty('--menu-right', Math.max(6, innerWidth - trigger.right) + 'px')
}

export function TenantInviteActions({ name, resend, revoke, remove }) {
  const id = useId()
  const actions = [
    ['Resend Invite', resend],
    ['Revoke Invite', revoke],
    ['Delete Invite', remove],
  ].filter(([, action]) => action)

  if (!actions.length) return null

  return <div className="tenant-invite-actions">
    <button type="button" className="tenant-row-menu-button" aria-label={'Invitation actions for ' + name}
      popoverTarget={id} onClick={(event) => positionTenantMenu(event, id, actions.length)}>
      <Ellipsis size={17} aria-hidden="true" />
    </button>
    <div id={id} popover="auto" className="tenant-row-menu phase-tenant-menu tenant-invite-menu">
      {actions.map(([label, action]) => <button key={label} type="button"
        className={action === remove ? 'tenant-invite-delete' : undefined}
        onClick={(event) => { event.currentTarget.parentElement.hidePopover(); action() }}>
        {label}
      </button>)}
    </div>
  </div>
}

export function TenantStatusControl({ row, targets, select, labeled = false }) {
  const id = useId()
  const status = tenantDisplayStatus(row)
  const statuses = targets
  if (!statuses.length) return labeled ? null : <TenantPill value={status} />

  return <>
    <button type="button" className={labeled ? "tenant-primary" : "tenant-status-trigger"} aria-label={'Change status for ' + companyName(row) + ', current status ' + status}
      popoverTarget={id} onClick={(event) => positionTenantMenu(event, id, statuses.length)}>{labeled ? <><RefreshCw size={15} aria-hidden="true" /> Change Status</> : <TenantPill value={status} />}</button>
    <div id={id} popover="auto" className="tenant-row-menu phase-tenant-menu tenant-status-options">
      {statuses.map(value=><button key={value} type="button" 
        onClick={()=>{document.getElementById(id).hidePopover();select(value)}}>{value}</button>)}
    </div>
  </>
}

export function TenantStatusConfirm({ row, targets, initialStatus = '', preview, actor, close, saved, commit, title = 'Change Tenant Status', fixedStatus }) {
  const tenantId = preview ? row.id : tenantIdOf(row)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [status,setStatus] = useState(initialStatus)
  const [reason,setReason] = useState('')
  async function submit(event) {
    event.preventDefault()
    if (busy || !targets.includes(status) || !reason.trim()) return
    setBusy(true)
    setError('')
    try {
      if (commit) {
        await commit(status, reason.trim())
      } else {
        await tenantAction(tenantId, 'status', {status, reason:reason.trim(), actor})
        saved(preview ? 'Tenant status updated in this browser.' : 'Tenant status updated.')
      }
    } catch (failure) {setError(failure.message)}
    finally {setBusy(false)}
  }
  return <UserDialog title={title} showClose className="tenant-refined-status" close={close}
    label={fixedStatus ? 'Confirm' : 'Confirm Status Change'} busy={busy} submitDisabled={!targets.includes(status) || !reason.trim()} error={error} submit={submit}>
    <dl className="tenant-status-summary"><div><dt>Tenant name</dt><dd>{companyName(row)}</dd></div><div><dt>Tenant ID</dt><dd>{tenantId}</dd></div><div><dt>Current status</dt><dd><TenantPill value={tenantDisplayStatus(row)} /></dd></div></dl>
    {fixedStatus ? <p>New status <TenantPill value={status} /></p> : <label>New status<select name="status" required value={status} onChange={event=>setStatus(event.target.value)}><option value="">Select status</option>{targets.map(value=><option key={value}>{value}</option>)}</select></label>}
    <label>Reason for change<textarea name="reason" required rows={3} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} /></label>
    {status==='Suspended'&&<p className="status-warning">{preview ? 'Suspension will update this tenant in the preview.' : 'Confirm that this tenant should be suspended.'}</p>}
  </UserDialog>
}
