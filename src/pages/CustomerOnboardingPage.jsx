import { previewFixtures } from '../app/previewMode.js'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader, PageState, PasswordInput } from '../components/FoundationUI.jsx'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { tenantCommercial } from '../features/billing/commercialModel.js'
import { createDemoMfaKey, InviteMfa, PasswordStrength, validInvitePassword, verifyDemoMfa } from '../features/users/InviteMfa.jsx'
import logo from '../assets/logo.png'
import OnboardingApplicationFields, { schema } from '../features/tenants/OnboardingApplicationFields.jsx'
import { registerOnboarding, saveApplicationDraft, useLocalTenants } from '../features/tenants/localTenantState.js'
import { applicationStatus, setupPending, applicationSections, completion, invitationStatus } from '../features/tenants/onboardingApplicationModel.js'
import '../styles/applicationOnboarding.css'

function Portal({ children }) {
  return <main className="customer-onboarding">
    <header className="customer-onboarding-brand"><img src={logo} alt="Atmar" /><Link to="/onboarding/help">Help</Link></header>
    {children}
  </main>
}
export default function CustomerOnboardingPage({ registration, help }) {
  const { applicationId, inviteId } = useParams()
  const tenants = useLocalTenants()
  if (!previewFixtures) return <Portal><PageState message="Customer onboarding preview is unavailable." /></Portal>
  if (help) return <Portal><PageHeader title="Onboarding help" description="Contact your ASP representative for assistance with your application or invitation." /><Link to="/onboarding/register">Registration</Link></Portal>
  if (registration) return <Portal><Registration key={inviteId ?? 'public'} inviteId={inviteId} tenant={tenants.find(({ invitation }) => invitation?.id === inviteId && inviteId)} /></Portal>
  const tenant = tenants.find(({ onboarding }) => onboarding?.id === applicationId)
  if (!tenant || sessionStorage.getItem('asp-customer-application') !== applicationId) return <Portal><PageState type="error" message="Open your registration or invitation to resume this application." /><Link to="/onboarding/register">Registration</Link></Portal>
  if (tenant.invitation?.status === 'Accepted' && (tenant.grant?.status !== 'Active' || tenant.status !== 'Active' || tenantCommercial(readCommercial(), tenant.id).subscription?.status !== 'Active')) return <Portal><PageState message="Onboarding in progress — complete your EmaraTax appointment to activate your tenant." /></Portal>
  return <Portal><Application key={applicationId} tenant={tenant} tenants={tenants} /></Portal>
}

function Registration({ inviteId, tenant }) {
  const [error,setError] = useState('')
  const navigate = useNavigate()
  const invite = tenant?.invitation
  const status = invite && invitationStatus(invite)
  if (inviteId && status === 'Sent') return <InvitationAcceptance invite={invite} tenant={tenant} />
  if (inviteId && status === 'Accepted') return <PageState message="Onboarding in progress — complete your EmaraTax appointment to activate your tenant." />
  if (inviteId && !['Sent','Accepted'].includes(status)) return <PageState type="error" message={'Invitation ' + (status?.toLowerCase() ?? 'unavailable') + '. Contact your ASP representative.'} />

  function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (data.get('password') !== data.get('confirmation')) { setError('Passwords must match.'); return }
    try {
      const id = registerOnboarding({ name:data.get('name').trim(),email:data.get('email'),inviteId })
      sessionStorage.setItem('asp-customer-application',id)
      navigate('/onboarding/application/' + id)
    } catch (failure) { setError(failure.message) }
  }

  return <section className="panel customer-registration">
    <PageHeader title={invite ? 'Accept invitation' : 'Customer registration'} description="Development preview · Email verification is unavailable." />
    {invite && <p>{tenant.name} · {tenant.type ?? 'Parent Company'} · {status}</p>}
    <form className="tenant-form" onSubmit={submit}>
      <label>Full name<input name="name" defaultValue={invite?.name ?? ''} required maxLength={120} /></label>
      <label>Business email<input name="email" type="email" readOnly={Boolean(invite)} defaultValue={invite?.email ?? ''} required /></label>
      <PasswordInput name="password" label="Password" required minLength={12} autoComplete="new-password" />
      <PasswordInput name="confirmation" label="Confirm password" required minLength={12} autoComplete="new-password" />
      <label className="customer-check"><input type="checkbox" required /> Accept preview terms for local onboarding</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="tenant-primary">Continue onboarding</button>
    </form>
    <Link to="/account/sign-in">Sign in with an existing account</Link>
  </section>
}

function InvitationAcceptance({ invite, tenant }) {
  const [step, setStep] = useState(1)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [setupKey, setSetupKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function next(event) {
    event.preventDefault()
    setError('')
    if (step === 1) {
      if (!validInvitePassword(password) || password !== confirmation) return
      setSetupKey(createDemoMfaKey()); setPassword(''); setConfirmation(''); setStep(2)
    } else if (step === 2) {
      setBusy(true)
      try {
        if (!await verifyDemoMfa(setupKey, new FormData(event.currentTarget).get('code'))) throw new Error('Enter a valid authenticator code.')
        setSetupKey(''); setStep(3)
      } catch (failure) { setError(failure.message) }
      finally { setBusy(false) }
    } else {
      try {
        const id = registerOnboarding({ name: invite.name ?? tenant.name, email: invite.email, inviteId: invite.id })
        sessionStorage.setItem('asp-customer-application', id)
        navigate('/onboarding/application/' + id)
      } catch (failure) { setError(failure.message) }
    }
  }
  return <section className="panel customer-registration">
    <PageHeader title="Accept invitation" description={tenant.name} />
    <p className="tenant-muted">Test onboarding. Credentials are only used for this preview.</p>
    <form className="tenant-form" onSubmit={next}>
      {step === 1 && <><h2>Set your password</h2>
        <PasswordInput name="password" label="Password" required minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} />
        <PasswordInput name="confirmation" label="Confirm password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} />
        <PasswordStrength password={password} />
      </>}
      {step === 2 && <><h2>Set up MFA</h2><InviteMfa setupKey={setupKey} email={invite.email} /></>}
      {step === 3 && <p>MFA setup complete.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="tenant-primary" disabled={busy || step === 1 && (!validInvitePassword(password) || password !== confirmation)}>
        {step === 3 ? 'Continue to your tenant portal' : step === 2 ? 'Verify code' : 'Continue'}
      </button>
    </form>
  </section>
}

function Application({ tenant, tenants }) {
  const application = tenant.onboarding
  const [params,setParams] = useSearchParams()
  const [draft,setDraft] = useState(application.draft)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [confirmed,setConfirmed] = useState(false)
  const corrections = application.corrections ?? []
  const correctionSections = new Set(corrections.map(({section}) => section))
  const editable = ['Draft','Action Required'].includes(application.status)
  const sections = [...applicationSections.filter(([id]) => application.status !== 'Action Required' || correctionSections.has(id)),['review','Review & submit']]
  const selected = sections.find(([id]) => id === params.get('step'))
  const [section,title] = selected ?? sections.find(([id]) => id !== 'documents' && id !== 'review' && !draft[id]?.complete) ?? sections[0]
  const index = sections.findIndex(([id]) => id === section)
  const documentCorrections = corrections.filter(({section}) => section === 'documents')
  const allowedDocuments = application.status === 'Action Required' && documentCorrections.length && documentCorrections.every(({documentId}) => documentId) ? new Set(documentCorrections.map(({documentId}) => documentId)) : null

  function go(next) { setError(''); setParams({step:next}) }
  function save(event, submit = false, advance = false) {
    event.preventDefault()
    const next = section === 'review' || section === 'documents' ? draft : { ...draft, [section]: { ...draft[section], ...(section === 'company' ? { type: draft.company?.type ?? 'Parent Company' } : {}), complete: advance || draft[section]?.complete } }
    try {
      saveApplicationDraft(application.id,next,submit)
      setDraft(next)
      setError('')
      setNotice(submit ? 'Application submitted in this browser.' : 'Draft saved.')
      if (advance) go(sections[index+1][0])
    } catch (failure) { setError(failure.message) }
  }
  return <div className="customer-application">
    <PageHeader title={draft.company?.name || tenant.name} description={'Application ID · ' + application.id} actions={<strong className="tenant-status">{applicationStatus(application.status)}</strong>} />
    <label className="customer-progress">Completion {completion(draft)}%<progress max={100} value={completion(draft)} /></label>
    {notice && <p className="company-success" role="status">{notice}</p>}
    {applicationStatus(application.status) === setupPending && <p>Tenant status ? {tenant.status}</p>}
    {application.submittedAt && <p>Submitted <time dateTime={application.submittedAt}>{new Date(application.submittedAt).toLocaleDateString('en-AE')}</time></p>}
    {application.rejection && <p className="status-warning">Rejection reason · {application.rejection}</p>}
    {corrections.length > 0 && <ul className="customer-corrections">{corrections.map(({section,reason},index) => <li key={index}><strong>{applicationSections.find(([id]) => id === section)?.[1]}</strong> · {reason}</li>)}</ul>}
    {editable && <section className="panel customer-application-panel">
      <nav className="tenant-detail-tabs" aria-label="Onboarding sections">{sections.map(([id,label]) => <Link key={id} to={'?step='+id} aria-current={section === id ? 'step' : undefined}>{label}</Link>)}</nav>
      <form className="tenant-form" onSubmit={(event) => save(event,section === 'review',section !== 'review')}>
        <h2>{title}</h2>
        {section === 'review' ? <>
          <dl className="tenant-facts">{applicationSections.map(([id,label]) => <div key={id}><dt>{label}</dt><dd>{id === 'documents' ? Object.values(draft.documents ?? {}).map((doc) => doc.fileName).join(', ') || 'No files selected' : id === 'structure' ? (draft.structure?.branches?.length ?? 0) + ' branches' : (schema[id] ?? []).filter(([key]) => draft[id]?.[key]).map(([key,name]) => name + ': ' + draft[id][key]).join(' ? ') || 'Incomplete'}</dd></div>)}</dl>
          <label className="customer-check"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required /> I confirm the information provided is accurate.</label>
        </> : <OnboardingApplicationFields key={section} section={section} draft={draft} tenant={tenant} tenants={tenants} allowedDocuments={allowedDocuments} update={(key,value) => setDraft((current) => ({ ...current,[key]: key === 'documents' ? value : { ...value, complete: false } }))} />}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="tenant-actions">
          {index > 0 && <button className="tenant-secondary" type="button" onClick={() => go(sections[index-1][0])}>Back</button>}
          <button className="tenant-secondary" type="button" onClick={save}>Save Draft</button>
          <button className="tenant-primary" type="submit" disabled={section === 'review' && !confirmed}>{section === 'review' ? 'Submit Application' : 'Continue'}</button>
        </div>
      </form>
    </section>}
  </div>
}
