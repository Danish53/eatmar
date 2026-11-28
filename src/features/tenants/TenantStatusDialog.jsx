import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { tenantRequest } from './api.js'

export function TenantStatus({ status }) {
  return <span className={'tenant-status ' + status.toLowerCase().replaceAll(' ', '-')}>{status}</span>
}

const statusPermissions = { Active: 'tenants:reactivate', Suspended: 'tenants:suspend', Archived: 'tenants:archive' }

const statusActions = {
  'In Onboarding': ['Archived'], Active: ['Suspended', 'Archived'],
  Suspended: ['Active', 'Archived'], Archived: [],
}

export function tenantStatusOptions(status, permissions) {
  return (statusActions[status] ?? []).filter((value) => permissions.has(statusPermissions[value]))
}

export default function TenantStatusDialog({ tenant, permissions, onCancel, onSuccess }) {
  const options = tenantStatusOptions(tenant.status, permissions)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const dialog = useRef(null)
  const [next, setNext] = useState('')
  const [reason, setReason] = useState('')
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      element.close()
      root.style.overflow = overflow
    }
  }, [])

  const [closing, setClosing] = useState(false)

  async function dismiss(callback) {
    if (closing) return
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setClosing(true)
      await dialog.current.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px)' }], { duration: 110, fill: 'forwards' }).finished.catch(() => {})
    }
    callback()
  }

  async function save(event) {
    event.preventDefault()
    if (saving || closing || !options.includes(next) || !reason.trim()) return
    setSaving(true)
    setError('')
    try {
      const result = await tenantRequest('/' + encodeURIComponent(tenant.id) + '/status', {
        data: { status: next, reason: reason.trim() },
      })
      await dismiss(() => onSuccess(result))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }


  return (
    <dialog className={'tenant-status-dialog status-change-dialog' + (closing ? ' is-closing' : '')} ref={dialog} aria-labelledby="status-dialog-title" onCancel={(event) => { event.preventDefault(); if (!saving) dismiss(onCancel) }}>
      <header className="status-modal-header">
        <div>
          <h2 id="status-dialog-title">Change Tenant Status</h2>
          <p className="tenant-muted">Choose a new status for {tenant.name}.</p>
        </div>
        <button type="button" className="icon-button" aria-label="Close status dialog" disabled={saving || closing} onClick={() => dismiss(onCancel)}><X size={18} aria-hidden="true" /></button>
      </header>
      <form className="tenant-form" onSubmit={save}>
        <div className="status-current"><span>Current status</span><TenantStatus status={tenant.status} /></div>
        <label>New status
          <select name="status" value={next} onChange={(event) => setNext(event.target.value)} required disabled={saving}>
            <option value="">Select status</option>
            {options.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        {next && <p className={'status-impact' + (next === 'Active' ? '' : ' status-warning')}>{{
          Active: 'Restores access to sending and receiving invoices.',
          Suspended: 'Pauses sending and receiving. Invoice history stays readable.',
          Archived: 'Makes this tenant permanently read-only.',
        }[next]}</p>}
        <label>Reason<textarea name="reason" required rows={3} disabled={saving} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this tenant’s status is changing." /></label>
        <p className="tenant-muted">This change and its reason will appear in the audit log.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="tenant-actions"><button type="button" disabled={saving} onClick={onCancel}>Cancel</button><button className="tenant-primary" disabled={saving || !next || !reason.trim()}>{saving ? 'Saving...' : 'Confirm Status Change'}</button></div>
      </form>
    </dialog>
  )
}

