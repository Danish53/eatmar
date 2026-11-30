import InviteGuide from './InviteGuide.jsx'
import { useState } from 'react'
import { readManagedAccount, userRequest } from '../users/api.js'
import { isTenantPreview } from './tenantFlowData.js'

export default function TenantEnvironmentBanner({ environment }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = isTenantPreview()
  const activeEnvironment = environment ?? readManagedAccount()?.environment
  if (!preview && !['test', 'sandbox'].includes(String(activeEnvironment).toLowerCase())) return null
  const canSwitch = !preview && readManagedAccount()?.canSwitchEnvironment

  async function change(event) {
    if (!canSwitch || event.target.value !== 'Live') return
    setBusy(true)
    setError('')
    try {
      await userRequest('/api/super-admin/environment', { data: { environment: 'Live' } })
      window.location.reload()
    } catch (failure) {
      setBusy(false)
      setError(failure.message)
    }
  }

  return <aside className="super-tenant-environment">
    <span>You are in Test environment &mdash; nothing here reaches Peppol or FTA. <InviteGuide /></span>
    <label>Environment <select value="Test" onChange={change} disabled={!canSwitch || busy}><option>Test</option><option>Live</option></select></label>
    {error && <p className="form-error" role="alert">{error}</p>}
  </aside>
}
