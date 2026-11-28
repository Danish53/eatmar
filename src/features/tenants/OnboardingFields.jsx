import { emirates, participantId, plans, legalTypes } from './model.js'
import TenantRelationshipFields from './TenantRelationshipFields.jsx'

function Field({ label, name, draft, update, error, validationMessage, onValidation, required = true, ...props }) {
  const id = 'onboard-' + name
  return <label>
    <span>{label} {required && <span className="onboard-required" aria-hidden="true">*</span>}</span>
    <input name={name} id={id} value={draft[name]} onChange={(event) => update(name, event.target.value)} required={required}
      onInvalid={validationMessage ? () => onValidation(name, validationMessage) : undefined} aria-invalid={error ? true : undefined} aria-describedby={error ? id + '-error' : undefined} {...props} />
    {error && <span id={id + '-error'} className="form-error">{error}</span>}
  </label>
}

function Choice({ label, name, options, draft, update }) {
  return <label>
    <span>{label} <span className="onboard-required" aria-hidden="true">*</span></span>
    <select name={name} value={draft[name]} onChange={(event) => update(name, event.target.value)} required>
      <option value="">Select {label.toLowerCase()}</option>
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  </label>
}

export function OnboardingCheck({ name, draft, update, children }) {
  return <label className="tenant-check onboarding-check"><input type="checkbox" name={name} checked={draft[name]} onChange={(event) => update(name, event.target.checked)} required />{children}</label>
}

function ReviewFacts({ title, items, onEdit }) {
  return <section><header><h3>{title}</h3><button type="button" className="tenant-link-button" aria-label={'Edit ' + title} onClick={onEdit}>Edit</button></header><dl className="tenant-facts onboarding-facts">{items.filter(([, value]) => value).map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>
  ))}</dl></section>
}

export default function OnboardingFields({ step, onEdit, draft, update, existing, errors, onValidation, relationship, groupLink }) {
  const fields = { draft, update }
  const optional = { ...fields, required: false, maxLength: 250 }
  switch (step) {
    case 0: return <div className="onboarding-company-groups">
      {!existing && <TenantRelationshipFields {...relationship} />}
      <section><h3>Company information</h3><div className="onboarding-grid">
        <Field label="Legal Company Name" name="name" {...fields} />
        {!existing && <>
          <Field label="Trading Name" name="tradeName" {...optional} />
          <label>Company logo (PNG or JPEG, up to 64 KB)<input type="file" accept="image/png,image/jpeg" onChange={(event) => {
            const input = event.target
            const file = input.files[0]
            update('logo', '')
            if (!file) return
            if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 65536) {
              input.value = ''
              onValidation('logo', 'Choose a PNG or JPEG up to 64 KB.')
              return
            }
            const reader = new FileReader()
            reader.onload = () => { if (input.files[0] === file) update('logo', reader.result) }
            reader.onerror = () => onValidation('logo', 'The logo file could not be read.')
            reader.readAsDataURL(file)
          }} />{errors.logo && <span className="form-error">{errors.logo}</span>}{draft.logo && <span className="tenant-muted">Logo selected</span>}</label>
        </>}
        <Field label="Trade Licence Number / Document" name="licence" {...fields} />
        <Choice label="Plan" name="plan" options={plans} {...fields} />
      </div></section>
      <section><h3>Business address</h3><div className="onboarding-grid">
        <Choice label="Emirate" name="emirate" options={emirates} {...fields} />
        <Field label="Full Business Address" name="address" placeholder="Street, area, emirate" {...fields} />
        {!existing && <>
          <Field label="City" name="city" {...fields} />
          <label>Country<input value="United Arab Emirates" readOnly /></label>
          <Field label="Currency" name="currency" pattern="[A-Za-z]{3}" maxLength={3} {...fields} />
          <Field label="Building Number" name="building" {...optional} />
          <Field label="Street Name" name="street" {...optional} />
          <Field label="Postal Code" name="postalCode" {...optional} />
        </>}
      </div></section>
      <section><h3>Primary contact</h3><div className="onboarding-grid">
        <Field label="Contact Person Name" name="contact" {...fields} />
        <Field label="Contact Email" name="contactEmail" type="email" {...fields} />
        <Field label="Contact Phone" name="phone" type="tel" {...fields} />
        {!existing && <>
          <Field label="Fax" name="fax" type="tel" {...optional} />
          <Field label="Billing Contact Email" name="billingEmail" type="email" {...optional} />
          <Field label="Technical Contact Email" name="technicalEmail" type="email" {...optional} />
          <Field label="Compliance Contact Email" name="complianceEmail" type="email" {...optional} />
        </>}
      </div></section>
      <section><h3>First tenant administrator</h3>      <div className="onboarding-grid">
        <Field label="Full Name" name="adminName" maxLength={250} {...fields} />
        <Field label="Email Address" name="email" type="email" {...fields} />
        <label>Role<input value="Tenant Admin" readOnly /></label>
      </div>
      <p className="tenant-muted">The invitation is issued on activation. The recipient sets their own password and enrolls in MFA.</p>
      {existing?.adminInvite?.status && <p className="tenant-muted">Invitation status: {existing.adminInvite.status}</p>}
      </section>
    </div>
    case 1: return <div className="onboarding-grid">
      <label>VAT Registered? <select name="vat" required value={draft.vat ? 'yes' : 'no'} onChange={(event) => update('vat', event.target.value === 'yes')}><option value="yes">Yes</option><option value="no">No</option></select></label>
      {draft.vat && <Field label="TRN" name="trn" inputMode="numeric" pattern="1[0-9]{12}03" title="15 digits, starting with 1 and ending in 03" maxLength={15} error={errors.trn} validationMessage="Enter a 15-digit TRN starting with 1 and ending in 03." onValidation={onValidation} {...fields} />}
      <Field label="TIN" name="tin" inputMode="numeric" pattern="[0-9]{10}" title="10 digits" maxLength={10} error={errors.tin} validationMessage="Enter a 10-digit TIN." onValidation={onValidation} {...fields} />
      <Choice label="Legal registration type" name="legalType" options={legalTypes} {...fields} />
      <Field label="Legal registration ID" name="legalId" {...fields} />
      <Field label="Issuing authority" name="authority" {...fields} />
      {!existing && <>
        <Field label="VAT Tax Scheme" name="vatScheme" {...fields} />
        <Field label="Trade Licence Expiry" name="licenceExpiry" type="date" {...optional} />
        <Field label="Registration Authority / Passport Country" name="legalJurisdiction" {...optional} />
        <Choice label="Free Zone" name="freeZone" options={['Yes', 'No']} {...fields} />
        <Field label="Additional Legal Information" name="legalInformation" {...optional} />
        <Field label="Seller Identifier (IBT-029)" name="sellerIdentifier" {...optional} />
        <Field label="Seller Identifier Scheme (IBT-029-1)" name="sellerScheme" {...optional} />
      </>}
    </div>
    case 2: return <>
      <div className="onboarding-grid">
        <label>Participant ID<input value={participantId(draft.tin)} readOnly /></label>
        <label>Related TIN<input value={draft.tin} readOnly /></label>
        <label>Participant ID Scheme<input value="0235" readOnly /></label>
        <label>Electronic Address<input value={participantId(draft.tin)} readOnly /></label>
      </div>
      <OnboardingCheck name="participantConfirmed" {...fields}>I confirm the generated Participant ID.</OnboardingCheck>
    </>
    case 3: return <>
      <p className="tenant-muted">{existing ? 'Review the company details before approving activation.' : 'Review the details below. The tenant will be created with In Onboarding status.'}</p>
      <div className="onboarding-review">
        <ReviewFacts title="Company" onEdit={() => onEdit(0)} items={[
          ['Legal name', draft.name], ['Trading name', draft.tradeName], ['Company logo', draft.logo && 'Selected'],
          ['Company type', groupLink || existing?.parentCompany ? 'Subsidiary Company' : 'Parent Company'],
          ['Parent company', groupLink?.parentName ?? existing?.parentCompany?.name],
          ['Trade licence', draft.licence], ['Plan', draft.plan],
          ['Address', draft.address], ['Emirate', draft.emirate], ['City', draft.city],
          ['Building', draft.building], ['Street', draft.street], ['Postal code', draft.postalCode], ['Currency', draft.currency],
        ]} />
        <ReviewFacts title="Tax and legal registration" onEdit={() => onEdit(1)} items={[
          ['TIN', draft.tin], ['VAT registered', draft.vat ? 'Yes' : 'No'], ['TRN', draft.vat ? draft.trn : ''], ['VAT scheme', draft.vatScheme],
          ['Legal registration type', draft.legalType], ['Registration number', draft.legalId], ['Issuing authority', draft.authority],
          ['Licence expiry', draft.licenceExpiry], ['Free Zone', draft.freeZone], ['Jurisdiction', draft.legalJurisdiction],
          ['Additional information', draft.legalInformation], ['Seller identifier', draft.sellerIdentifier], ['Seller identifier scheme', draft.sellerScheme],
        ]} />
        <ReviewFacts title="Participant ID" onEdit={() => onEdit(2)} items={[
          ['Participant ID', participantId(draft.tin)], ['Confirmation', draft.participantConfirmed ? 'Confirmed' : 'Pending'],
        ]} />
        <ReviewFacts title="Contacts and first administrator" onEdit={() => onEdit(0)} items={[
          ['Company contact', draft.contact], ['Company email', draft.contactEmail], ['Telephone', draft.phone], ['Fax', draft.fax],
          ['Billing email', draft.billingEmail], ['Technical email', draft.technicalEmail], ['Compliance email', draft.complianceEmail],
          ['Administrator name', draft.adminName], ['Administrator email', draft.email],
          ['Invitation', existing?.adminInvite?.status ?? 'Issued on activation'],
        ]} />
      </div>
    </>
    default: return null
  }
}
