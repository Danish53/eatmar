import { useState } from 'react'
import { Mail } from 'lucide-react'
import { PasswordInput } from '../components/FoundationUI.jsx'
import { Link } from 'react-router-dom'
import logo from '../assets/logo.png'
import { staticPreview } from '../app/previewMode.js'
import '../styles/login.css'

export default function LoginPage({ onSignIn }) {
  const [remembered] = useState(() => localStorage.getItem('asp-remembered-email') ?? '')

  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData(event.currentTarget)
      await onSignIn()
      if (!staticPreview) {
        if (form.has('remember')) localStorage.setItem('asp-remembered-email', form.get('email'))
        else localStorage.removeItem('asp-remembered-email')
      }
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-layout">
      <section className="login-card" aria-labelledby="sign-in">
        <header className="login-header">
          <img className="login-logo" src={logo} alt="Atmar" width={680} height={228} />
          <h1 id="sign-in">Super Admin sign in</h1>
          <p>UAE e-invoicing platform</p>
          <small>{staticPreview ? 'Static demo preview' : 'Development preview'}</small>
        </header>
        <form className="login-form" onSubmit={handleSubmit}>
          {!staticPreview && <><div className="login-field">
            <label htmlFor="email">Work email</label>
            <div className="login-input">
              <Mail size={17} aria-hidden="true" />
              <input id="email" type="email" name="email" placeholder="name@company.com" defaultValue={remembered} autoComplete="off" required />
            </div>
          </div>
          <PasswordInput id="password" name="password" placeholder="Enter your password" autoComplete="off" required />
          <div className="login-options">
            <label><input name="remember" type="checkbox" defaultChecked={Boolean(remembered)} /> Remember email</label>
            <Link to="/forgot-password">Forgot password?</Link>
          </div></>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="login-submit" type="submit" disabled={busy}>{staticPreview ? 'Open demo dashboard' : busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        {!staticPreview && <Link className="managed-link" to="/account/sign-in">Sign in with your invited account</Link>}
      </section>
    </main>
  )
}
