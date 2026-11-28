import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PasswordInput } from '../components/FoundationUI.jsx'
import logo from '../assets/logo.png'
import '../styles/login.css'

export default function PasswordRecoveryPage() {
  const reset = useLocation().pathname === '/reset-password'
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const mismatch = reset && data.get('password') !== data.get('confirm')
    setError(mismatch ? 'Passwords must match.' : '')
    setConfirmed(!mismatch)
    if (!mismatch) event.currentTarget.reset()
  }

  return <main className="login-layout">
    <section className="login-card" aria-labelledby="recovery-title">
      <header className="login-header">
        <img className="login-logo" src={logo} alt="Atmar" width={680} height={228} />
        <h1 id="recovery-title">{reset ? 'Reset password' : 'Forgot password'}</h1>
        <p>Account recovery preview</p>
      </header>
      <form className="login-form" onSubmit={submit} onChange={() => { setConfirmed(false); setError('') }}>
        {reset ? <>
          <PasswordInput name="password" label="New password" required minLength={12} autoComplete="new-password" aria-describedby="password-rule" />
          <small id="password-rule">Use at least 12 characters.</small>
          <PasswordInput name="confirm" label="Confirm password" required minLength={12} autoComplete="new-password" error={error} />
        </> : <div className="login-field">
          <label htmlFor="recovery-email">Work email</label>
          <div className="login-input"><input id="recovery-email" name="email" type="email" autoComplete="email" required /></div>
        </div>}
        {confirmed && <p role="status">{reset ? 'Passwords validated. Updates require an account recovery service.' : 'Email validated. Reset delivery requires an account recovery service.'}</p>}
        <button type="submit" className="login-submit">{reset ? 'Validate password' : 'Validate email'}</button>
      </form>
      <Link className="managed-link" to="/login">Back to sign in</Link>
      {!reset && <Link className="managed-link" to="/reset-password">Preview reset password form</Link>}
    </section>
  </main>
}
