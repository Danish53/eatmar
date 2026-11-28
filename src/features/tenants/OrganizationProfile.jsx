import { useState } from 'react'
import { emirates, legalTypes, participantId } from './model.js'
import { tenantRequest } from './api.js'

const contactRoles = ['Billing', 'Technical', 'Compliance']

function TextField({ label, value, onChange, ...props }) {
  return <label>{label}<input value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} {...props} /></label>
}

function ProfileSection({ title, children }) {
  return <section className="org-section"><h3>{title}</h3>{children}</section>
}

function TaxProfile({ tenant, send, busy, canRequest, canApprove }) {
  const [requesting, setRequesting] = useState(false)
  const [tin, setTin] = useState(tenant.tin)
  const [vat, setVat] = useState(Boolean(tenant.trn))
  const pending = tenant.taxChange
  const canRequestChange = canRequest && tenant.status !== 'In Onboarding'

  async function submitRequest(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const ok = await send('/request-tax-change', { tin, vat, trn: values.get('trn') ?? '', reason: values.get('reason') }, 'Tax change submitted for platform review.')
    if (ok) setRequesting(false)
  }

  async function review(event) {
    event.preventDefault()
    const reason = new FormData(event.currentTarget).get('reason')
    const decision = event.nativeEvent.submitter.value
    await send('/review-tax-change', { requestId: pending.id, decision, reason }, decision === 'approve' ? 'Tax change approved and audited.' : 'Tax change rejected and audited.')
  }

  return <ProfileSection title="Tax identifiers">
    <dl className="tenant-facts org-tax-facts">
      {[['TRN', tenant.trn], ['TIN', tenant.tin], ['Participant ID', tenant.participant]].map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>
      ))}
    </dl>
    {pending && <div className="org-tax-review">
      <h4>Pending platform approval</h4>
      <p className="tenant-muted">Requested TIN {pending.identifiers.tin} · TRN {pending.identifiers.trn || '—'} · Participant ID {pending.identifiers.participant}</p>
      <p className="tenant-muted">{pending.reason}</p>
      {canApprove && <form className="tenant-form" onSubmit={review}>
        <label>Platform review reason<textarea name="reason" rows={2} required disabled={busy} /></label>
        <div className="tenant-actions">
          <button type="submit" value="reject" disabled={busy}>Reject</button>
          <button type="submit" value="approve" className="tenant-primary" disabled={busy}>Approve tax change</button>
        </div>
      </form>}
    </div>}
    {canRequestChange && !pending && !requesting && <button type="button" className="tenant-secondary" disabled={busy} onClick={() => { setTin(tenant.tin); setVat(Boolean(tenant.trn)); setRequesting(true) }}>Request tax change</button>}
    {canRequestChange && requesting && !pending && <form className="tenant-form org-tax-review" onSubmit={submitRequest}>
      <div className="org-grid">
        <TextField label="Proposed TIN" value={tin} onChange={setTin} inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required />
        <label>VAT registered<select value={vat ? 'yes' : 'no'} onChange={(event) => setVat(event.target.value === 'yes')}><option value="yes">Yes</option><option value="no">No</option></select></label>
        {vat && <label>Proposed TRN<input name="trn" defaultValue={tenant.trn} inputMode="numeric" pattern="1[0-9]{12}03" maxLength={15} required /></label>}
        <TextField label="Proposed Participant ID" value={/^\d{10}$/.test(tin) ? participantId(tin) : ''} readOnly />
      </div>
      <label>Reason for change<textarea name="reason" rows={2} required /></label>
      <div className="tenant-actions"><button type="button" disabled={busy} onClick={() => setRequesting(false)}>Cancel</button><button className="tenant-primary" disabled={busy}>Submit for approval</button></div>
    </form>}
  </ProfileSection>
}

export default function OrganizationProfile({ tenant, onUpdate, permissions, initiallyEditing = false, summary }) {
  const [draft, setDraft] = useState(tenant.profile)
  const editable = tenant.status !== 'Archived' && permissions.has('organization:manage')
  const [editing, setEditing] = useState(initiallyEditing && editable)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const profile = editing ? draft : tenant.profile

  function change(key, value) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  async function send(action, data, success) {
    setBusy(true)
    setMessage(null)
    try {
      onUpdate(await tenantRequest('/' + encodeURIComponent(tenant.id) + action, { data }))
      setMessage({ success })
      return true
    } catch (error) {
      setMessage({ error: error.message })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function save(event) {
    event.preventDefault()
    const { locations, ...fields } = draft
    if (await send('/organization', fields, 'Organization profile saved.')) setEditing(false)
  }

  function upload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 65_536) {
      setMessage({ error: 'Choose a PNG or JPEG logo up to 64 KB.' })
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => change('logo', reader.result)
    reader.onerror = () => setMessage({ error: 'The logo file could not be read.' })
    reader.readAsDataURL(file)
  }

  const input = (label, key, props) => <TextField label={label} value={profile[key]} onChange={(value) => change(key, value)} {...props} />

  return <div className="organization-profile">
    {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'form-error org-feedback' : 'company-success'}>{message.error || message.success}</p>}
    <form className="tenant-form org-edit-form" onSubmit={save}>
      <div className="tenant-actions org-actions">
        {editable && !editing && <button type="button" className="tenant-secondary" disabled={busy} onClick={() => { setDraft(tenant.profile); setEditing(true); setMessage(null) }}>Edit profile</button>}
        {editing && <><button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button><button className="tenant-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></>}
      </div>
      {!editing && summary ? summary : <fieldset disabled={!editing || busy} className="org-fields">
        <ProfileSection title="Company and address">
          <div className="org-grid">
            {input('Legal name', 'name', { required: true })}
            {input('Trade name', 'tradeName')}
            {input('Trade licence number', 'licence', { required: true })}
            {input('Trade licence expiry', 'licenceExpiry', { type: 'date' })}
            <label>Legal registration type<select value={profile.legalType} onChange={(event) => change('legalType', event.target.value)} required>{legalTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Emirate<select value={profile.emirate} onChange={(event) => change('emirate', event.target.value)} required>{emirates.map((item) => <option key={item}>{item}</option>)}</select></label>
            {input('Phone', 'phone', { type: 'tel', required: true })}
            {input('Organization email', 'contactEmail', { type: 'email', required: true })}
            {input('Full registered address', 'address', { required: true })}
            <TextField label="Country" value="United Arab Emirates" readOnly />
            <TextField label="Issuing authority" value={tenant.authority} readOnly />
            {Object.entries({ city: 'City', building: 'Building number', street: 'Street', postalCode: 'Postal code', freeZone: 'Free Zone', legalJurisdiction: 'Registration jurisdiction', legalInformation: 'Additional legal information', fax: 'Fax' }).map(([key, label]) => (
              <TextField key={key} label={label} value={tenant.onboardingDetails?.[key]} readOnly />
            ))}
            {input('Website', 'website', { type: 'url', placeholder: 'https://example.com' })}
          </div>
        </ProfileSection>
        <ProfileSection title="Invoice settings">
          <div className="org-grid">
            {input('Default currency', 'currency', { required: true, maxLength: 3, pattern: '[A-Za-z]{3}' })}
            <label>Default location<select value={profile.defaultLocation} onChange={(event) => change('defaultLocation', event.target.value)}>
              <option value="">None selected</option>
              {profile.locations.map(({ id, name, status }) => <option key={id} value={id} disabled={status !== 'Active'}>{name}{status !== 'Active' ? ' (inactive)' : ''}</option>)}
            </select></label>
            <div className="org-logo">
              {profile.logo && <img src={profile.logo} alt="Invoice PDF logo" />}
              {editing ? <><label>Invoice PDF logo<input type="file" accept="image/png,image/jpeg" onChange={upload} /></label>
                {profile.logo && <button type="button" className="tenant-link-button" onClick={() => change('logo', '')}>Remove logo</button>}</> : <span>{profile.logo ? 'Invoice PDF logo' : 'No PDF logo uploaded'}</span>}
            </div>
          </div>
          {profile.locations.length ? <div className="table-scroll" role="region" aria-label="Locations and invoice numbering" tabIndex={0}>
            <table className="org-locations"><thead><tr><th scope="col">Location</th><th scope="col">Status</th><th scope="col">Invoice numbering series</th></tr></thead>
              <tbody>{profile.locations.map(({ id, name, status, branch }) => <tr key={id}>
                <td>{name}{branch && <small>{branch}</small>}{profile.defaultLocation === id && <small>Default</small>}</td><td>{status}</td>
                <td><input aria-label={'Numbering series for ' + name} value={profile.numbering[id] ?? ''} maxLength={32} onChange={(event) => change('numbering', { ...profile.numbering, [id]: event.target.value })} placeholder="Optional" /></td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="tenant-muted">No locations recorded for this tenant.</p>}
        </ProfileSection>
        <ProfileSection title="Contact persons">
          {contactRoles.map((name) => {
            const role = name.toLowerCase()
            const contact = profile.contacts[role]
            return <div key={role} className="org-contact"><h4>{name} contact</h4><div className="org-grid">
              {Object.entries({ name: 'Name', email: 'Email', phone: 'Phone' }).map(([key, label]) => <TextField key={key} label={label}
                value={contact?.[key]} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                onChange={(value) => change('contacts', { ...profile.contacts, [role]: { ...contact, [key]: value } })} />)}
            </div></div>
          })}
        </ProfileSection>
      </fieldset>}
    </form>
    <TaxProfile tenant={tenant} send={send} busy={busy} canRequest={tenant.status !== 'Archived' && permissions.has('tax:request')} canApprove={tenant.status !== 'Archived' && permissions.has('tax:approve')} />
  </div>
}

