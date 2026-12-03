import { useId, useEffect, useRef } from 'react'

const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' })
export const userDate = (date) => date ? formatter.format(new Date(date)) : '—'

export function userScope(tenantId, extra = {}) {
  const params = new URLSearchParams(extra)
  if (tenantId) { params.set('tenant', tenantId); params.set('admin', '1') }
  return params.size ? '?' + params : ''
}

export function UserStatus({ status }) {
  return <span className={'tenant-status ' + status.toLowerCase()}>{({ Invited: 'Pending invitation', Deactivated: 'Inactive' })[status] ?? status}</span>
}

export function UserAvatar({ user }) {
  return <span className="user-admin-avatar" aria-hidden="true">{user.avatar ? <img src={user.avatar} alt="" /> : user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0].toUpperCase()).join('')}</span>
}

export async function userFormData(form) {
  const data = Object.fromEntries(new FormData(form))
  if (data.avatar instanceof File) {
    const file = data.avatar
    delete data.avatar
    if (file.size) {
      if (file.size > 65536 || !['image/png', 'image/jpeg'].includes(file.type)) throw new Error('Choose a PNG or JPEG image up to 64 KB.')
      data.avatar = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error('The profile image could not be read.'))
        reader.readAsDataURL(file)
      })
    }
  }
  return data
}

export function UserDialog({ title, busy, error, close, submit, label, children, submitDisabled = false, showClose = false, hideCancel = false, hideSubmit = false, secondaryAction, className = '' }) {
  const dialog = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { element.close(); document.documentElement.style.overflow = overflow }
  }, [])
  return <dialog ref={dialog} className={'tenant-status-dialog status-change-dialog ' + className} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); if (!busy) close() }}>
    <header className="status-modal-header"><h2 id={titleId}>{title}</h2>{showClose && <button type="button" className="icon-button" aria-label="Close dialog" disabled={busy} onClick={close}>&times;</button>}</header>
    <form className="tenant-form" onSubmit={submit}>
      <fieldset className="user-admin-dialog-fields" disabled={busy}>{children}</fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      {(!hideCancel || !hideSubmit || secondaryAction) && <div className="tenant-actions">{!hideCancel && <button type="button" className="tenant-secondary" onClick={close} disabled={busy}>Cancel</button>}{secondaryAction}{!hideSubmit && <button type="submit" className="tenant-primary" disabled={busy || submitDisabled}>{busy ? 'Working...' : label}</button>}</div>}
    </form>
  </dialog>
}
