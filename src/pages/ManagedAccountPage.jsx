import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { InviteMfa, PasswordStrength, validInvitePassword } from '../features/users/InviteMfa.jsx'
import logo from '../assets/logo.png'
import { userRequest } from '../features/users/api.js'
import '../styles/login.css'
import '../styles/users.css'

export default function ManagedAccountPage({ onSignIn, invitation = false }) {
  const { token } = useParams()
  const [password, setPassword] = useState('')
  const [setup, setSetup] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!invitation) return
    const controller = new AbortController()
    userRequest('invitation/setup', { data: { token }, publicRequest: true, signal: controller.signal })
      .then(setSetup).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [invitation, token])

  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      if (invitation && !validInvitePassword(data.password, 12)) throw new Error('Use at least 12 characters, one uppercase letter and one number.')
      if (invitation && data.password !== data.confirmPassword) throw new Error('Passwords must match.')
      const payload = invitation ? { token, password: data.password, code: data.code } : data
      onSignIn(await userRequest(invitation ? 'invitation/accept' : 'sign-in', { data: payload, publicRequest: true }))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="login-layout">
    <section className="login-card tenants-view">
      <header className="login-header">
        <img className="login-logo" src={logo} alt="Atmar" width={680} height={228} />
        <h1>{invitation ? 'Accept your invitation' : 'Account sign in'}</h1>
        {invitation && setup && <p>{setup.email}</p>}
      </header>
      {invitation && !setup && !error && <p role="status" className="tenant-muted">Checking invitation…</p>}
      {(!invitation || setup) && <form className="tenant-form account-form" onSubmit={submit}>
        {!invitation && <label>Email<input type="email" name="email" autoComplete="username" required /></label>}
        <label>{invitation ? 'Create password' : 'Password'}<input type="password" name="password" autoComplete={invitation ? 'new-password' : 'current-password'} minLength={invitation ? 12 : undefined} maxLength={128} onChange={invitation ? event => setPassword(event.target.value) : undefined} required /></label>
        {invitation && <>
          <label>Confirm password<input type="password" name="confirmPassword" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
          <PasswordStrength password={password} minLength={12} />
          <h2>Set up MFA</h2><InviteMfa setupKey={setup.key} email={setup.email} />
        </>}
        {!invitation && <label>Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>}
        <button type="submit" className="login-submit" disabled={busy}>{busy ? 'Working…' : invitation ? 'Continue to your tenant portal' : 'Sign in'}</button>
      </form>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <Link className="managed-link" to={invitation ? '/account/sign-in' : '/login'}>{invitation ? 'Go to account sign in' : 'Back to platform sign in'}</Link>
    </section>
  </main>
}
