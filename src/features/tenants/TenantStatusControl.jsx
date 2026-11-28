import { useId, useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { tenantStatuses } from './localTenantState.js'
import { companyName } from './tenantDirectoryModel.js'
import { tenantAction, tenantDisplayStatus, tenantIdOf } from './tenantFlowData.js'
import TenantPill from './TenantPill.jsx'

export function TenantStatusControl({ row, targets, select }) {
  const id = useId()
  const status = tenantDisplayStatus(row)
  const statuses = [...new Set([...tenantStatuses, ...targets, status].filter(Boolean))]
  if (!status) return <TenantPill value={status} />
  function position(event) {
    const trigger = event.currentTarget.getBoundingClientRect()
    const menu = document.getElementById(id)
    const height = Math.min(10 + statuses.length * 32, Math.max(0, innerHeight - 16))
    menu.style.setProperty('--menu-top', Math.max(4, trigger.bottom + height + 8 > innerHeight ? trigger.top - height - 4 : trigger.bottom + 4) + 'px')
    menu.style.setProperty('--menu-right', Math.max(6, innerWidth - trigger.right) + 'px')
  }
  return <>
    <button type="button" className="tenant-status-trigger" aria-label={'Change status for ' + companyName(row) + ', current status ' + status}
      popoverTarget={id} onClick={position}><TenantPill value={status} /></button>
    <div id={id} popover="auto" className="tenant-row-menu phase-tenant-menu tenant-status-options">
      {statuses.map(value=><button key={value} type="button" disabled={!targets.includes(value)} aria-current={value===status ? 'true' : undefined}
        onClick={()=>{document.getElementById(id).hidePopover();select(value)}}>{value}</button>)}
    </div>
  </>
}

export function TenantStatusConfirm({ row, targets, initialStatus = '', preview, actor, close, saved }) {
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
      await tenantAction(tenantId, 'status', {status, reason:reason.trim(), actor})
      saved(preview ? 'Tenant status updated in this browser.' : 'Tenant status updated.')
    } catch (failure) {setError(failure.message)}
    finally {setBusy(false)}
  }
  return <UserDialog title="Change Tenant Status" showClose className="tenant-refined-status" close={close}
    label="Confirm Status Change" busy={busy} submitDisabled={!targets.includes(status) || !reason.trim()} error={error} submit={submit}>
    <dl className="tenant-status-summary"><div><dt>Tenant name</dt><dd>{companyName(row)}</dd></div><div><dt>Tenant ID</dt><dd>{tenantId}</dd></div><div><dt>Current status</dt><dd><TenantPill value={tenantDisplayStatus(row)} /></dd></div></dl>
    <label>New status<select name="status" required value={status} onChange={event=>setStatus(event.target.value)}><option value="">Select status</option>{targets.map(value=><option key={value}>{value}</option>)}</select></label>
    <label>Reason for change<textarea name="reason" required rows={3} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} /></label>
    {status==='Suspended'&&<p className="status-warning">{preview ? 'Suspension will update this tenant in the preview.' : 'Confirm that this tenant should be suspended.'}</p>}
  </UserDialog>
}
