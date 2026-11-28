import { Component, useId, useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'

export function PageHeader({ title, description, actions }) {
  return <header className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions}</header>
}

export function PageState({ type = 'empty', message, retry }) {
  return <div className="empty-state" role={type === 'error' ? 'alert' : 'status'}>
    {type === 'loading' && <span className="tenant-skeleton" aria-hidden="true" />} <span>{message}</span>
    {retry && <button type="button" className="tenant-secondary" onClick={retry}>Retry</button>}
  </div>
}

export class PageErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) return <PageState type="error" message="The workspace page could not load." retry={() => window.location.reload()} />
    return this.props.children
  }
}

export function PasswordInput({ label = 'Password', id, error, ...props }) {
  const fallback = useId()
  const inputId = id ?? fallback
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return <div className="login-field">
    <label htmlFor={inputId}>{label}</label>
    <div className="login-input">
      <LockKeyhole size={17} aria-hidden="true" />
      <input id={inputId} type={visible ? 'text' : 'password'} aria-invalid={Boolean(error)} aria-describedby={error ? inputId + '-error' : undefined} {...props} />
      <button type="button" className="icon-button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} onClick={() => setVisible(!visible)}><Icon size={18} aria-hidden="true" /></button>
    </div>
    {error && <small className="form-error" id={inputId + '-error'}>{error}</small>}
  </div>
}
