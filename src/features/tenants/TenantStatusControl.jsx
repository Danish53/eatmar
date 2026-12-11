import { useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { RefreshCw } from 'lucide-react'
import { companyName } from './tenantDirectoryModel.js'
import { tenantAction, tenantDisplayStatus, tenantIdOf, tenantDisplayId } from './tenantFlowData.js'
import TenantPill from './TenantPill.jsx'
import { groupTrnOf } from './taxGroup.js'

// Opens the status dialog directly; the new status is chosen inside it.
export function TenantStatusControl({ row, targets, select, labeled = false }) {
  const status = tenantDisplayStatus(row)
  if (!targets.length) return labeled ? null : <TenantPill value={status} />
  return <button type="button" className={labeled ? "tenant-primary" : "tenant-status-trigger"} aria-haspopup="dialog" aria-label={'Change status for ' + companyName(row) + ', current status ' + status}
    onClick={() => select()}>{labeled ? <><RefreshCw size={15} aria-hidden="true" /> Change Status</> : <TenantPill value={status} />}</button>
}

// What the tenant status means for invoicing.
const effects = {
  Active: 'Invoicing is enabled: the tenant can send, receive and report invoices once its Grant is active and a plan is chosen.',
  Suspended: 'Invoicing is disabled. Users can still sign in and view data, but cannot send, receive or report invoices.',
  Archived: 'The tenant is closed. History stays read-only and invoicing is disabled.',
}

export function TenantStatusConfirm({ row, targets, initialStatus = '', preview, actor, close, saved, commit, title = 'Change Status', fixedStatus }) {
  const tenantId = preview ? row.id : tenantIdOf(row)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [status,setStatus] = useState(initialStatus || (targets.length === 1 ? targets[0] : ''))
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
    <div className="tenant-status-who"><div><strong>{companyName(row)}</strong><small>{tenantDisplayId(row)}</small></div><TenantPill value={tenantDisplayStatus(row)} /></div>
    {tenantDisplayStatus(row) === 'Pending Approval' && <p className="tenant-status-note">Group TRN (from EmaraTax): <strong>{groupTrnOf(row) || '—'}</strong></p>}
    {fixedStatus ? <p className="tenant-status-note">New status: <TenantPill value={status} /></p> : <div className="tenant-status-choices" role="radiogroup" aria-label="New status">
      <span>New status</span>
      <div>{targets.map(value => <label key={value}><input type="radio" name="status" value={value} required checked={status === value} onChange={() => setStatus(value)} />{value}</label>)}</div>
    </div>}
    <label>Reason<textarea name="reason" required rows={3} maxLength={500} placeholder="Why is the status changing?" value={reason} onChange={event=>setReason(event.target.value)} /></label>
    {effects[status] && <p className={status === 'Active' ? 'tenant-status-note' : 'status-warning'}>{effects[status]}</p>}
  </UserDialog>
}
