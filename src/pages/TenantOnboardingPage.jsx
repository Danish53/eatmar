import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { Navigate, useParams } from 'react-router-dom'
import TenantEnvironmentBanner from '../features/tenants/TenantEnvironmentBanner.jsx'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, onboardingAction, useTenantResource } from '../features/tenants/tenantFlowData.js'
import { emirates, legalTypes, participantId } from '../features/tenants/model.js'
import '../styles/superAdminTenants.css'
import '../styles/tenantOnboarding.css'

const titles = ['Company details', 'Tax details', 'Participant ID', 'Company structure', 'First users', 'Peppol & SMP', 'Review & Activate']
const companyFields = [
  ['tradeName', 'Trade name'], ['licence', 'Trade licence number'], ['licenceExpiry', 'Trade licence expiry', 'date'],
  ['legalId', 'Legal registration ID'], ['authority', 'Issuing authority'], ['address', 'Address'], ['phone', 'Phone', 'tel'],
  ['email', 'Email', 'email'], ['website', 'Website', 'url'],
]

export default function TenantOnboardingPage({ account }) {
  const { tenantId } = useParams()
  const preview = isTenantPreview()
  if (!account && !preview) return <Navigate to="/account/sign-in" replace />
  if (!preview && account.tenantId !== tenantId) return <main className="tenant-message" role="alert">Not authorised</main>
  return <BusinessWizard key={tenantId} tenantId={tenantId} />
}

function BusinessWizard({ tenantId }) {
  const preview = isTenantPreview()
  const [revision, refresh] = useState(0)
  const { data, error } = useTenantResource(preview ? null : '/api/onboarding/' + encodeURIComponent(tenantId), revision)
  const tenant = useLocalTenants().find((row) => row.id === tenantId)
  if (!preview && error) return <main className="tenant-message"><p role="alert">{[401, 403].includes(error.status) ? 'Not authorised' : error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></main>
  if (!preview && !data) return <main className="tenant-message" role="status">Loading onboarding... <span className="tenant-skeleton" /></main>
  if (!preview) {
    const registry = data.emaraTax ?? data.registry
    const registryCompany = registry ? Object.fromEntries(['legalName', 'licence', 'licenceExpiry', 'legalType', 'legalId', 'authority', 'address', 'emirate'].filter((key) => registry[key] != null).map((key) => [key, registry[key]])) : {}
    return <WizardForm tenantId={tenantId} initial={{ ...data, legalName: registry?.legalName ?? data.company?.legalName ?? data.legalName,
      company: { ...registryCompany, ...data.company }, tax: { tin: registry?.tin, trn: registry?.trn, vatRegistered: Boolean(registry?.trn), ...data.tax },
      missingRegistry: !registry && !data.registryLoaded }} />
  }
  if (tenant?.invitation && !tenant.onboarding) return <Navigate to={'/onboarding/invitation/' + tenant.invitation.id} replace />
  if (tenant?.onboarding) return <Navigate to={'/onboarding/application/' + tenant.onboarding.id} replace />
  if (!tenant) return <main className="tenant-message" role="alert">Invitation not found in this browser.</main>
  return <WizardForm tenantId={tenantId} initial={{
    legalName: tenant.name, step: tenant.onboardingStep, status: tenant.status,
    company: { email: tenant.email, ...tenant.profile },
    tax: { tin: tenant.tin ?? tenant.expectedTin, trn: tenant.trn, vatRegistered: tenant.vatRegistered, groupMember: tenant.vatGroup?.member, groupName: tenant.vatGroup?.name, representativeTrn: tenant.vatGroup?.representativeTrn },
    structure: { branches: tenant.branches, locations: tenant.locations, defaultLocation: tenant.profile?.defaultLocation, voluntaryIntraGroup: tenant.voluntaryIntraGroup },
    users: { invited: Boolean(tenant.users.length), email: tenant.users[0]?.email },
  }} />
}

function WizardForm({ tenantId, initial }) {
  const [step, setStep] = useState(Math.min(6, Math.max(0, (initial.step ?? 1) - 1)))
  const [draft, setDraft] = useState({ company: initial.company ?? {}, tax: initial.tax ?? {}, structure: initial.structure ?? {}, users: initial.users ?? {} })
  const [failure, setFailure] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(initial.status === 'Pending Approval')
  const [addedUnit, setAddedUnit] = useState('')
  const [unitName, setUnitName] = useState('')
  const [locationName, setLocationName] = useState('')
  const [invited, setInvited] = useState(Boolean(initial.users?.invited))
  const [networkTick, refreshNetwork] = useState(0)
  const preview = isTenantPreview()
  const network = useTenantResource(!preview && step === 5 ? '/api/onboarding/' + encodeURIComponent(tenantId) + '/network' : null, networkTick)
  useEffect(() => {
    if (preview || step !== 5) return
    const timer = setInterval(() => refreshNetwork((value) => value + 1), 8000)
    return () => clearInterval(timer)
  }, [preview, step])
  const mandates = network.data?.mandates ?? network.data
  const networkReady = mandates?.fta === 'Active' && mandates?.peppol === 'Active' && mandates?.smp === 'Published'
  const id = draft.tax.tin && /^[0-9]{10}$/.test(draft.tax.tin) ? participantId(draft.tax.tin) : ''
  const flags = { vat: Boolean(draft.tax.vatRegistered), group: Boolean(draft.tax.groupMember) }
  const locations = draft.structure.locations ?? []
  const branches = draft.structure.branches ?? []

  function change(section, key, value) {
    setFailure('')
    setFieldErrors((previous) => ({ ...previous, [key]: undefined }))
    if (section === 'users' && key === 'email') setInvited(false)
    setDraft((previous) => ({ ...previous, [section]: { ...previous[section], [key]: value } }))
  }

  function taxErrors(tax) {
    return {
      ...(!/^[0-9]{10}$/.test(tax.tin ?? '') ? { tin: 'Enter a 10-digit TIN.' } : {}),
      ...(tax.vatRegistered && !/^1[0-9]{12}03$/.test(tax.trn ?? '') ? { trn: 'Enter 15 digits starting with 1 and ending with 03.' } : {}),
      ...(tax.groupMember && !/^1[0-9]{12}03$/.test(tax.representativeTrn ?? '') ? { representativeTrn: 'Enter the representative’s 15-digit TRN.' } : {}),
    }
  }

  async function save(event) {
    event.preventDefault()
    if (busy) return
    if (step === 2 && !id) return
    if (step === 3 && (!locations.length || !locations.some((location) => (location.id ?? location.name) === draft.structure.defaultLocation))) { setFieldErrors({ defaultLocation: 'Add at least one location and select a default.' }); return }
    if (step === 5 && !preview && !networkReady) return
    if (step === 1) {
      const errors = taxErrors(draft.tax)
      setFieldErrors(errors)
      if (Object.keys(errors).length) return
    }
    setBusy(true)
    setFailure('')
    try {
      if (step === 4) {
        if (!invited) {
          await onboardingAction(tenantId, 'invite', { email: draft.users.email })
          setInvited(true)
          return
        }
      } else if (step === 6) {
        await onboardingAction(tenantId, 'submit', { confirmed: true })
        setSubmitted(true)
        return
      } else if (step !== 5) {
        const payloads = [draft.company, { ...draft.tax, trn: flags.vat ? draft.tax.trn : '', groupName: flags.group ? draft.tax.groupName : '', representativeTrn: flags.group ? draft.tax.representativeTrn : '' }, { participantId: id, confirmed: true }, draft.structure]
        await onboardingAction(tenantId, step, payloads[step])
      }
      setStep((value) => value + 1)
    } catch (problem) {
      if (step === 1 && /\b(TRN|TIN)\b/i.test(problem.message)) {
        setFieldErrors({ [/\bTRN\b/i.test(problem.message) ? 'trn' : 'tin']: problem.message })
      } else setFailure(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const text = (section, key, label, options = {}) => <label key={key}>{label}<input value={draft[section][key] ?? ''} onChange={(event) => {
    const value = event.target.value
    change(section, key, value)
    if (section === 'tax' && options.inputMode) {
      const message = taxErrors({ ...draft.tax, [key]: value })[key]
      setFieldErrors((previous) => ({ ...previous, [key]: message }))
    }
  }} aria-invalid={Boolean(fieldErrors[key])} {...options} />{fieldErrors[key] && <small className="form-error" role="alert">{fieldErrors[key]}</small>}</label>
  const select = (section, key, label, values) => <label>{label}<select required value={draft[section][key] ?? ''} onChange={(event) => change(section, key, event.target.value)}><option value="">Select</option>{values.map((value) => <option key={value}>{value}</option>)}</select></label>
  const toggle = (section, key, label) => <label>{label}<select value={draft[section][key] ? 'yes' : 'no'} onChange={(event) => change(section, key, event.target.value === 'yes')}><option value="no">No</option><option value="yes">Yes</option></select></label>

  if (submitted) return <main className="super-onboarding"><section className="panel tenant-section"><h1>Pending Approval</h1><p>A platform admin will approve activation.</p></section></main>

  return <main className="super-onboarding tenants-view">
    <TenantEnvironmentBanner environment={initial.environment} />
    <header className="page-heading"><div><h1>Business Onboarding</h1><p>Step {step + 1} of 7</p></div></header>
    <form className="panel tenant-section tenant-form" onSubmit={save}>
      <nav className="onboarding-stepper business-onboarding-stepper" aria-label="Onboarding progress"><ol>{titles.map((title, index) => <li key={title}><button type="button" disabled aria-current={index === step ? 'step' : undefined}><span className="onboarding-step-number">{index + 1}</span>{title}</button></li>)}</ol></nav>
      <h2>{titles[step]}</h2>
      <fieldset className="user-admin-dialog-fields" disabled={busy}>
        {step === 0 && <div className="user-admin-grid">
          {initial.missingRegistry && <p className="tenant-muted">Could not load your EmaraTax record &mdash; please enter the details and we will verify them.</p>}
          {initial.legalName ? <label className="tenant-locked-field">Legal name<span><Lock size={14} aria-hidden="true" /><input readOnly value={initial.legalName} /></span></label> : text('company', 'legalName', 'Legal name', { required: true })}
          {companyFields.map(([key, label, type = 'text']) => text('company', key, label, { type, required: !['tradeName', 'website'].includes(key) }))}
          {select('company', 'legalType', 'Legal registration type', legalTypes)}
          {select('company', 'emirate', 'Emirate', emirates)}
        </div>}
        {step === 1 && <div className="user-admin-grid">
          {toggle('tax', 'vatRegistered', 'VAT registered')}
          {flags.vat && text('tax', 'trn', 'TRN', { inputMode: 'numeric', maxLength: 15 })}
          {text('tax', 'tin', 'TIN', { inputMode: 'numeric', maxLength: 10 })}
          {toggle('tax', 'groupMember', 'VAT Tax Group member')}
          {flags.group && <><p className="tenant-muted">Each member keeps its own TIN and Participant ID.</p>{text('tax', 'groupName', 'Group name', { required: true })}{text('tax', 'representativeTrn', 'Representative TRN', { inputMode: 'numeric', maxLength: 15 })}</>}
        </div>}
        {step === 2 && <label className="tenant-locked-field">Participant ID<span><Lock size={14} aria-hidden="true" /><input readOnly value={id} /></span></label>}
        {step === 3 && <>
          <label>Same legal entity or separate legal entity?<select value={addedUnit} onChange={(event) => setAddedUnit(event.target.value)}><option value="">Select relationship</option><option value="branch">Same legal entity</option><option value="subsidiary">Separate legal entity</option></select></label>
          {addedUnit === 'subsidiary' && <p className="tenant-muted">A subsidiary is a separate tenant with its own onboarding — it is not added here.</p>}
          {addedUnit === 'branch' && <div className="tenant-actions"><label>Branch name<input value={unitName} onChange={(event) => setUnitName(event.target.value)} /></label><button type="button" className="tenant-secondary" disabled={!unitName.trim()} onClick={() => { change('structure', 'branches', [...branches, { name: unitName.trim() }]); setUnitName(''); setAddedUnit('') }}>Add Branch</button></div>}
          {branches.map((branch, index) => <p className="tenant-muted" key={index}>{branch.name} · Branch — uses parent Participant ID <button type="button" className="tenant-link-button" onClick={() => change('structure', 'branches', branches.filter((_, position) => position !== index))}>Remove from form</button></p>)}
          <div className="tenant-actions"><label>Location name<input value={locationName} onChange={(event) => setLocationName(event.target.value)} /></label><button type="button" className="tenant-secondary" disabled={!locationName.trim() || locations.some((location) => location.name === locationName.trim())} onClick={() => { change('structure', 'locations', [...locations, { id: crypto.randomUUID(), name: locationName.trim() }]); setLocationName('') }}>Add Location</button></div>
          <label>Default location<select value={draft.structure.defaultLocation ?? ''} onChange={(event) => change('structure', 'defaultLocation', event.target.value)}><option value="">Select location</option>{locations.map((location) => <option key={location.id ?? location.name} value={location.id ?? location.name}>{location.name}</option>)}</select></label>
          {fieldErrors.defaultLocation && <small className="form-error" role="alert">{fieldErrors.defaultLocation}</small>}
          {toggle('structure', 'voluntaryIntraGroup', 'Voluntary intra-group invoicing')}
          {initial.settings?.intraGroupExclusion && <p className="tenant-muted">Configured exclusion period: {initial.settings.intraGroupExclusion.from} to {initial.settings.intraGroupExclusion.to}.</p>}
        </>}
        {step === 4 && <>{text('users', 'email', 'Tenant administrator email', { type: 'email', required: true })}{invited && <p className="company-success" role="status">{preview ? 'Invitation saved locally.' : 'Invite sent'}</p>}</>}
        {step === 5 && <>
          {preview && <p className="tenant-muted">Network status is unavailable in this frontend preview. You can continue to review.</p>}
          {network.error && <p className="form-error" role="alert">{network.error.message} <button type="button" className="tenant-link-button" onClick={() => refreshNetwork((value) => value + 1)}>Retry</button></p>}
          <ul className="super-tenant-units"><li>AE:FTA: {mandates?.fta ?? 'Unverified'}</li><li>Peppol: {mandates?.fta === 'Active' ? mandates.peppol ?? 'Pending' : 'Disabled until AE:FTA is active'}</li><li>SMP: {mandates?.smp ?? 'Unverified'}</li></ul>
       </>}
        {step === 6 && <dl className="tenant-facts">{[
          ['Legal name', initial.legalName ?? draft.company.legalName], ...companyFields.map(([key, label]) => [label, draft.company[key]]),
          ['Emirate', draft.company.emirate], ['Legal registration type', draft.company.legalType], ['VAT registered', flags.vat ? 'Yes' : 'No'],
          ['TRN', flags.vat ? draft.tax.trn : undefined], ['TIN', draft.tax.tin], ['VAT Tax Group', flags.group ? draft.tax.groupName : 'No'],
          ['Representative TRN', flags.group ? draft.tax.representativeTrn : undefined], ['Participant ID', id], ['Branches', branches.map((branch) => branch.name).join(', ')],
          ['Locations', locations.map((location) => location.name).join(', ')], ['Administrator email', draft.users.email],
        ].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      </fieldset>
      {failure && <p role="alert" className="form-error">{failure}</p>}
      <div className="tenant-actions">
        {step > 0 && step !== 2 && <button type="button" className="tenant-secondary" disabled={busy} onClick={() => { setStep((value) => value - 1); setFailure(''); setFieldErrors({}) }}>Back</button>}
        <button type="submit" className="tenant-primary" disabled={busy || step === 2 && !id || step === 5 && !preview && !networkReady}>{busy ? 'Working…' : step === 2 || step === 6 ? 'Confirm' : step === 4 && !invited ? 'Send Invite' : 'Next'}</button>
      </div>
    </form>
  </main>
}
