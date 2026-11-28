import { useEffect, useRef, useState } from 'react'

export default function ConfirmIdentityDialog() {
  const [challenge, setChallenge] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef(null)

  useEffect(() => {
    function show(event) {
      event.preventDefault()
      setError('')
      setChallenge(event.detail)
    }
    window.addEventListener('asp-confirm-identity', show)
    return () => window.removeEventListener('asp-confirm-identity', show)
  }, [])

  useEffect(() => {
    if (!challenge) return
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [challenge])

  function cancel() {
    challenge.cancel()
    setChallenge(null)
  }

  async function submit(event) {
    event.preventDefault()
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      await challenge.verify(credentials)
      setChallenge(null)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (!challenge) return null
  return <dialog ref={dialog} className="tenant-status-dialog tenants-view" aria-labelledby="identity-dialog-title" onCancel={(event) => { event.preventDefault(); if (!busy) cancel() }}>
    <header className="status-modal-header"><div><h2 id="identity-dialog-title">Confirm your identity</h2><p className="tenant-muted">Enter your password and a fresh authenticator code.</p></div></header>
    <form className="tenant-form" onSubmit={submit}>
      <label>Password<input type="password" name="password" required maxLength={128} autoComplete="current-password" disabled={busy} /></label>
      <label>Authenticator code<input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" disabled={busy} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="tenant-actions"><button type="button" disabled={busy} onClick={cancel}>Cancel</button><button className="tenant-primary" disabled={busy}>{busy ? 'Verifying…' : 'Verify'}</button></div>
    </form>
  </dialog>
}
