import PlanEntitlements from '../features/billing/PlanEntitlements.jsx'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FoundationPage from './FoundationPage.jsx'
import { Bell, Building2, Lock, ShieldCheck, Wallet } from 'lucide-react'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { staticPreview } from '../app/previewMode.js'
import { readManagedAccount, userRequest } from '../features/users/api.js'
import { useUserData } from '../features/users/useUserData.js'
import { platformSections, sectionTitles } from '../features/users/platformSettingsModel.js'
import { readPlatformPolicy, savePreviewSupportSla, updatePlatformPolicy } from '../features/users/platformPolicy.js'
import '../styles/tenantDirectory.css'
import '../styles/platformSettings.css'

const permissionsMessage = 'You do not have permission to view Settings.'
const sectionIcons = { platform: Building2, security: ShieldCheck, billing: Wallet, invoicing: Bell }
const fields = {
  platform: ['name', 'supportEmail'], security: ['tenantMfa', 'sessionMinutes', 'inviteHours'],
  billing: ['graceDays'], invoicing: ['emailNotifications', 'highPriorityHours'],
}

function Locked({ label, children }) {
  return <div className="platform-setting-locked">
    <strong>{label}</strong><p><Lock size={14} aria-hidden="true" /> {children}</p>
  </div>
}

function SettingsCard({ section, values, environment, readOnly, saved }) {
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const Icon = sectionIcons[section]
  const value = draft ?? values
  const dirty = Boolean(draft && fields[section].some(key => String(draft[key]) !== String(values[key])))
  const change = (key, next) => {
    setDraft({ ...value, [key]: next })
    setError('')
    setNotice('')
  }
  const input = (label, key, props = {}) => <label>{label}<input {...props} value={value[key]} onChange={event => change(key, event.target.value)} /></label>
  const dropdown = (label, key, choices) => <label>{label}<select value={value[key]} onChange={event => change(key, event.target.value)}>
    {choices.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></label>
  async function save(event) {
    event.preventDefault()
    if (!dirty || readOnly || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const payload = Object.fromEntries(fields[section].map(key => [key, typeof values[key] === 'number' ? Number(draft[key]) : draft[key]]))
      const updated = staticPreview && section === 'invoicing' ? savePreviewSupportSla(payload.highPriorityHours)
        : await userRequest('platform-settings', { data: { section, values: payload } })
      saved(updated)
      setDraft(null)
      setNotice('Settings saved.')
    } catch (problem) { setError(problem.status === 403 ? permissionsMessage : problem.message) }
    finally { setBusy(false) }
  }
  return <section className="panel tenant-record-content platform-settings-card">
    <header className="platform-settings-heading"><span><Icon size={17} aria-hidden="true" /></span><h2>{sectionTitles[section]}</h2></header>
    <form className="tenant-form" onSubmit={save}>
      <fieldset className="platform-settings-grid" disabled={busy || readOnly}>
        {section === 'platform' && <>
          {input('Platform name', 'name', { required: true, maxLength: 80 })}
          {(!readOnly || value.supportEmail) && input('Support email', 'supportEmail', { type: 'email', required: true, maxLength: 254 })}
          <Locked label="Time zone">{value.timeZone} (locked)</Locked>
          <Locked label="Currency">{value.currency} (locked, UAE only)</Locked>
          <Locked label="Language">{value.language} (locked for now)</Locked>
        </>}
        {section === 'security' && <>
          <Locked label="MFA for platform staff">Required for platform staff (locked)</Locked>
          {dropdown('MFA for tenant users', 'tenantMfa', [['tenant','Tenant Admin decides'], ['required','Required for all tenant users']])}
          {dropdown('Session timeout', 'sessionMinutes', [[30,'30 minutes'], [60,'1 hour'], [480,'8 hours']])}
          {dropdown('Invite link expiry', 'inviteHours', [[1,'1 hour'], [2,'2 hours'], [24,'24 hours']])}
        </>}
        {section === 'billing' && <>
          <Locked label="Free allowance">{value.freeAllowance}</Locked>
          <Locked label="Free reset">{value.freeReset}</Locked>
          <div className="platform-setting-wide"><Locked label="Free counting">{value.freeCounting}</Locked></div>
          <label>Over-limit behaviour<select disabled value={value.overLimit} aria-describedby="over-limit-note"><option>{value.overLimit}</option></select>
            <small id="over-limit-note" className="tenant-muted">Receiving never stops — Peppol receiving obligation.</small>
          </label>
          <div>{input('Past-due grace (days)', 'graceDays', { type: 'number', min: 0, max: 30, step: 1, required: true })}
            <small className="tenant-muted">Sending pauses after the grace period. Receiving continues.</small>
          </div>
        </>}
        {section === 'invoicing' && <>
          <Locked label="Invoice format">{value.invoiceFormat}</Locked>
          <Locked label="Record retention">{value.retention}</Locked>
          <div><label className="tenant-check"><input type="checkbox" disabled={staticPreview} checked={value.emailNotifications} onChange={event => change('emailNotifications', event.target.checked)} /> Email notifications</label>
            <small className="tenant-muted">Invoice rejection, tenant suspension and past-due alerts.</small>
          </div>
          <div>{input('Support SLA — High priority (hours)', 'highPriorityHours', { type: 'number', min: 1, step: 1, required: true })}<small className="tenant-muted">This is our own SLA, not an MoF rule.</small></div>
          <div className="platform-setting-locked platform-setting-wide">
            <strong>Current environment: {environment}</strong>
            <p className="tenant-muted">Switch to Live from the banner after go-live checks.</p>
          </div>
        </>}
      </fieldset>
      {section === 'billing' && <PlanEntitlements plans={readCommercial().plans} />}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="company-success" role="status">{notice}</p>}
      <div className="tenant-actions platform-settings-actions">
        <button className="tenant-secondary" type="button" disabled={!draft || busy} onClick={() => { setDraft(null); setError(''); setNotice('') }}>Cancel</button>
        <button className="tenant-primary" type="submit" disabled={readOnly || !dirty || busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  </section>
}

export default function SettingsPage() {
  const account = readManagedAccount()
  const [query] = useSearchParams()
  const personal = query.get('section') === 'profile'
  const denied = account && !account.permissions?.includes('platform:configure')
  const { data, error } = useUserData(personal || denied || staticPreview ? null : 'platform-settings')
  const [savedValues, setSavedValues] = useState(null)
  const values = savedValues ?? data ?? (staticPreview ? readPlatformPolicy() : null)
  const environment = String(account?.environment).toLowerCase() === 'live' ? 'Live' : 'Test'
  function saved(updated) {
    setSavedValues(updated)
    updatePlatformPolicy(updated)
  }
  if (personal) return <FoundationPage item={{ id: 'settings', label: 'Settings' }} account={account} />
  return <div className="tenants-view tenant-directory super-tenants">
    <PageHeader title="Settings" description="Review platform policies and preferences." />
    {denied ? <PageState type="error" message={permissionsMessage} /> : error ? <PageState type="error" message={error.startsWith('Forbidden') ? permissionsMessage : error} /> :
      !values ? <PageState type="loading" message="Loading settings…" /> :
      <>
        {staticPreview && <p className="tenant-muted">Support SLA changes are saved in this demo session.</p>}
        {platformSections.map(section => <SettingsCard key={section} section={section} values={values[section]} environment={environment} readOnly={staticPreview && section !== 'invoicing'} saved={saved} />)}
      </>}
  </div>
}
