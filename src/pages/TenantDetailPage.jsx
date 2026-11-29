import { useState } from 'react'
import { ArrowLeft, Lock } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { readManagedAccount } from '../features/users/api.js'
import { emirates, formatTenantDate } from '../features/tenants/model.js'
import { tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, resourceRows, tenantAction, tenantApi, tenantDisplayStatus, useTenantResource } from '../features/tenants/tenantFlowData.js'
import TenantInviteDialog from '../features/tenants/TenantInviteDialog.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { TenantEditorDialog } from '../features/tenants/TenantEditor.jsx'
import PreviewTenantPanels from '../features/tenants/PreviewTenantPanels.jsx'
import { TenantStatusConfirm } from '../features/tenants/TenantStatusControl.jsx'
import { invoiceDetailsPath, invoiceId } from '../features/invoices/invoiceMonitoring.js'
import { approved as hasApprovedApplication } from '../features/tenants/readinessModel.js'
import { companyName, companyType, managedStatusTargets, previewTargets } from '../features/tenants/tenantDirectoryModel.js'
import '../styles/tenants.css'
import '../styles/superAdminTenants.css'
import '../styles/tenantDirectory.css'

const tabs = [['overview', 'Overview'], ['organization', 'Organization Profile'], ['tax', 'Tax & Peppol'], ['users', 'Users'], ['invoices', 'Invoices'], ['billing', 'Quota & Billing'], ['certificates', 'Certificates'], ['audit', 'Audit Log']]
const aliases = { company: 'organization', structure: 'organization', locations: 'organization', branches: 'organization', documents: 'organization', 'legal-tax': 'tax', grant: 'tax', peppol: 'tax', activity: 'audit' }
const day = 86400000
const withKey = (row, index) => ({ ...row, id: row.id ?? row.uuid ?? index })
const reasons = new Set(['status', 'grant', 'retry'])
const titles = { status: 'Change Status', grant: 'Revoke Grant', branch: 'Add Branch', invite: 'Invite User', retry: 'Retry FTA report only', resend: 'Resend Invite' }
const contacts = ['Billing', 'Technical', 'Compliance']

function LockedField({ label, value, hint }) {
  return <label className="tenant-locked-field">{label}<span><Lock size={14} aria-hidden="true" /><input readOnly value={value ?? ''} placeholder="Unavailable" /></span>{hint && <small>{hint}</small>}</label>
}

function Facts({ values }) {
  return <dl className="tenant-facts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
}

export default function TenantDetailPage() {
  const { tenantId } = useParams()
  return <TenantDetail key={tenantId} tenantId={tenantId} />
}

function TenantDetail({ tenantId }) {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const [revision, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const preview = isTenantPreview()
  const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tenantId)
  const local = useLocalTenants()
  const response = useTenantResource(!preview && validId ? tenantApi(tenantId) : null, revision)
  const tenant = preview ? local.find(({ id }) => id === tenantId) : response.data?.tenant ?? response.data
  const account = readManagedAccount()
  const can = (permission) => preview || account?.permissions?.includes(permission)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [auditFilter, setAuditFilter] = useState({ action: '', actor: '' })
  const requested = params.get('tab')
  const visibleTabs = tabs
  const selected = aliases[requested] ?? requested
  const tab = tabs.find(([id]) => id === selected) ?? tabs[0]
  const back = state?.listUrl ?? tenantBase

  const direction = params.get('direction') === 'AP' ? 'AP' : 'AR'
  const listKey = { users: 'users', invoices: 'invoiceRecords', certificates: 'certificates', audit: 'audit' }[tab[0]]
  const disconnected = tenant && tenantDisplayStatus(tenant) === 'Disconnected'
  const sub = useTenantResource(!preview && tenant && !disconnected && listKey && !Array.isArray(tenant[listKey]) ? tenantApi(tenantId) + '/' + tab[0] + (tab[0] === 'invoices' ? '?direction=' + direction : '') : null, revision)
  const sectionRows = (key) => tenant[key === 'invoices' ? 'invoiceRecords' : key] ?? resourceRows(sub.data)
  if (!tenant) return <div className="tenants-view"><Link className="tenant-back" to={back}><ArrowLeft size={15} /> Back to tenants</Link>
    {response.error ? <div className="tenant-message"><p role="alert">{[401, 403].includes(response.error.status) ? 'Not authorised' : response.error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div> :
      <p className="tenant-message" role={preview || !validId ? 'alert' : 'status'}>{preview || !validId ? 'Tenant not found.' : 'Loading tenant...'}</p>}
  </div>
  const profile = tenant.profile ?? {}
  const grant = tenant.grant ?? (tenant.grantStatus && { status: tenant.grantStatus })
  const branches = tenant.branches ?? []
  const locations = tenant.locations ?? []
  const participant = tenant.participantId ?? tenant.participant
  const status = tenantDisplayStatus(tenant)
  const editable = preview && !['Archived', 'Disconnected'].includes(status)
  const parent = preview && local.find(({ id }) => id === tenant.parentId)
  const active = status === 'Active'
  const targets = preview ? previewTargets(tenant) : managedStatusTargets(status,can)
  const open = (type, row) => { setFailure(''); setDialog({ type, row }) }

  async function submit(event) {
    event.preventDefault()
    if (busy || disconnected) return
    const type = dialog.type
    const data = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    if (reasons.has(type) && !data.reason) { setFailure('Enter a reason.'); return }
    if (type === 'status' && !targets.includes(data.status)) { setFailure('Select an available status.'); return }
    if (type === 'retry') data.invoiceId = dialog.row.uuid
    setBusy(true)
    try {
      await tenantAction(tenantId, type, { ...data, actor: account?.name })
      setDialog(null)
      refresh((value) => value + 1)
      setNotice(type === 'invite' ? preview ? 'Invitation saved in this browser.' : 'Invite sent' : { status: 'Tenant status updated.', grant: 'Grant revoked.', branch: 'Branch added.', retry: 'FTA reporting retry recorded.', resend: 'Invitation recorded in this browser.' }[type])
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }

  const branchesList = <><p className="tenant-muted">Branch — uses parent Participant ID.</p><ul className="super-tenant-units">{branches.map((branch, index) => <li key={branch.id ?? index}>{branch.name}{branch.location && <small>{branch.location}</small>}</li>)}</ul>{branches.length === 0 && <p className="tenant-muted">No branches are recorded for this legal entity.</p>}</>
  const canResend = preview && tenant.status === 'Invited' && !disconnected
  const actions = targets.length > 0 && <button type="button" className="tenant-primary" onClick={() => open('status')}>Change Status</button>

  function content() {
    switch (tab[0]) {
      case 'overview': return <>
        <dl className="tenant-record-metrics">{[['Account status', <TenantPill value={status} />], ['Invoices this month', tenant.invoicesThisMonth ?? tenant.invoices], ['Users', tenant.userCount ?? tenant.users?.length], ['Onboarding status', tenant.stage]].filter(([, value]) => value != null).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {typeof tenant.onboardingProgress === 'number' && <label className="super-tenant-progress">Onboarding progress<progress max={100} value={tenant.onboardingProgress} /></label>}
      </>
      case 'organization': return <>
        <div className="user-admin-grid">
          <LockedField label="Legal name" value={tenant.legalName ?? tenant.name} /><LockedField label="TRN" value={tenant.trn} />
          <LockedField label="TIN" value={tenant.tin} /><LockedField label="Participant ID" value={participant} />
        </div>
        {active && <p className="tenant-muted super-tenant-lock"><Lock size={14} aria-hidden="true" /> Change needs platform approval</p>}
        <Facts values={[[ 'Trade name', profile.tradeName], ['Trade licence', profile.licence ?? tenant.licence], ['Trade licence expiry', formatTenantDate(profile.licenceExpiry)],
          ['Legal registration type', profile.legalType ?? tenant.legalType], ['Registration date', formatTenantDate(profile.registeredAt)], ['Registration ID', profile.legalId ?? tenant.legalId], ['Issuing authority', profile.authority ?? tenant.authority],
          ['Emirate', tenant.emirate], ['Full address', profile.address], ['City', profile.city], ['Postal code', profile.postalCode], ['Primary contact', profile.contactName], ['Phone', profile.phone], ['Email', profile.email ?? profile.contactEmail ?? tenant.contactEmail], ['Website', profile.website],
          ['Default currency', profile.currency ?? 'AED'], ['PDF logo', profile.logo && /^data:image\/(png|jpeg);base64,/.test(profile.logo) ? <img className="tenant-profile-logo" src={profile.logo} alt="Invoice PDF logo" /> : undefined],
          ...contacts.map((name) => { const contact = profile.contacts?.[name.toLowerCase()]; return [name + ' contact', contact && [contact.name, contact.email, contact.phone].filter(Boolean).join(' · ')] }),
        ]} />
        <h3>Branches</h3>
        {preview ? <PreviewTenantPanels tab="branches" tenant={tenant} editable={editable} /> : <>{branchesList}
          {can('organization:manage') && !disconnected && <button type="button" className="tenant-secondary" onClick={() => open('branch')}>Add Branch</button>}</>}
        {companyType(tenant) === 'Parent Company' && can('tenants:onboard') && !disconnected && <>
          <button type="button" className="tenant-secondary" onClick={() => open('subsidiary')}>Invite Subsidiary</button>
          <p className="tenant-muted">A subsidiary is a separate tenant with its own onboarding — it is invited here, completes EmaraTax appointment itself, and is linked to a group only after it becomes a tenant.</p>
        </>}
        <h3>Documents</h3><PreviewTenantPanels tab="documents" tenant={tenant} editable={preview && editable} />
        <h3>Locations</h3>
        <ul className="super-tenant-units">{locations.map((location) => <li key={location.id ?? location.name}>{location.name}{(location.default || profile.defaultLocation === location.id) && <TenantPill value="Default" />}{profile.numbering?.[location.id] && <small>Numbering series: {profile.numbering[location.id]}</small>}</li>)}</ul>
        {!locations.length && <p className="tenant-muted">No locations recorded.</p>}
      </>
      case 'tax': return <>
        <Facts values={[[ 'VAT registered', typeof tenant.vatRegistered === 'boolean' ? tenant.vatRegistered ? 'Yes' : 'No' : tenant.trn ? 'Yes' : undefined], ['TRN', tenant.trn], ['TIN', tenant.tin], ['Participant ID', participant || 'Not Configured'], ['VAT effective date', formatTenantDate(tenant.vatEffective)], ['Verification', tenant.taxVerification], ['FTA Tax Group reference', tenant.vatGroup?.name], ['VAT Tax Group member', tenant.vatGroup?.member ? 'Yes' : tenant.vatGroup ? 'No' : undefined], ['Representative TRN', tenant.vatGroup?.representativeTrn], ['AE:FTA mandate', tenant.mandates?.fta], ['Peppol', tenant.mandates?.fta === 'Active' ? tenant.mandates?.peppol : 'Disabled until AE:FTA is active'], ['SMP record status', tenant.smp?.status]]} />
        {tenant.vatGroup?.member && <p className="tenant-muted">Each member keeps its own TIN and Participant ID.</p>}
        {!participant && !tenant.smp?.status && <p className="tenant-muted">No Peppol or e-invoicing information is available for this tenant.</p>}
        <h3>Grant</h3>{grant ? <>
        <Facts values={[[ 'Grant ID', grant.grant_id ?? grant.id], ['Label', grant.label], ['Created date', formatTenantDate(grant.createdAt ?? grant.created_at)], ['External ID', grant.external_id ?? grant.externalId], ['Status', <TenantPill value={grant.status} />]]} />
        <h3>Scopes</h3>
        {grant.scopes?.length ? <ul className="super-tenant-scopes">{grant.scopes.map((scope) => <li className="tenant-status" key={scope}>{scope}</li>)}</ul> : <p className="tenant-muted">No scopes recorded.</p>}
        {grant.status === 'Active' && can('support:revoke_access') && <button type="button" className="tenant-secondary" onClick={() => open('grant')}>Revoke Grant</button>}
      </> : <p className="tenant-muted">No grant recorded for this tenant.</p>}</>
      case 'users': return <>
        {!disconnected && can('users:create') && <button type="button" className="tenant-primary" onClick={() => open('invite')}>Invite User</button>}
        <DataTable className="tenant-table" label="Tenant users" rows={sectionRows('users').map(withKey)} emptyMessage="No users have been invited." columns={[
          { id: 'name', label: 'Name' }, { id: 'email', label: 'Email' }, { id: 'role', label: 'Role' },
          { id: 'status', label: 'Status', render: (row) => <TenantPill value={row.expiry && Date.parse(row.expiry.slice(0, 10) + 'T00:00:00+04:00') <= Date.now() && ['Active', 'Invited'].includes(row.status) ? 'Expired' : row.status} /> },
          { id: 'mfa', label: 'MFA', render: (row) => typeof row.mfa === 'boolean' ? row.mfa ? 'On' : 'Off' : row.mfa },
          { id: 'lastLogin', label: 'Last Login', render: (row) => formatTenantDate(row.lastLogin) },
          { id: 'expiry', label: 'Expiry Date', render: (row) => formatTenantDate(row.expiry) },
        ]} />
      </>
      case 'invoices': return <>
        <div className="company-view-switch" aria-label="Invoice direction" role="group">{[['AR', 'AR (Sent)'], ['AP', 'AP (Received)']].map(([value, label]) => <button key={value} type="button" aria-pressed={direction === value} onClick={() => setParams({ tab: 'invoices', direction: value }, { state })}>{label}</button>)}</div>
        <DataTable className="tenant-table" rows={sectionRows('invoices').filter((row) => (!row.direction || row.direction === direction) && (!row.tenantId || row.tenantId === tenantId)).map(withKey)} label="Tenant invoices" emptyMessage="No invoices are available in this direction." columns={[
          { id: 'number', label: 'Invoice Number', render: (row) => {
            const reference = row.number ?? row.invoiceNumber
            const id = invoiceId(row)
            return id && (!row.tenantId || row.tenantId === tenantId) && can(direction === 'AR' ? 'invoices:view-sent' : 'invoices:view-received') ?
              <Link to={invoiceDetailsPath({ id, direction, tenantId })} state={{ listUrl: tenantBase + '/' + encodeURIComponent(tenantId) + '?tab=invoices&direction=' + direction }}>{reference || 'View invoice'}</Link> : reference || '—'
          } },
          { id: 'partner', label: 'Buyer / Seller', render: (row) => row.partner ?? (direction === 'AR' ? row.buyerName : row.sellerName) },
          { id: 'issued', label: 'Date', render: (row) => formatTenantDate(row.issuedAt ?? row.issued) },
          { id: 'amount', label: 'Amount', render: (row) => [row.amount, row.currency].filter((value) => value != null).join(' ') || '—' },
          { id: 'delivery', label: 'Delivery Status', render: (row) => <TenantPill value={row.deliveryStatus ?? row.delivery} /> },
          { id: 'fta', label: 'FTA/TDD Status', render: (row) => <div className="super-tenant-invoice-status"><TenantPill value={row.ftaStatus ?? row.fta} />
            {(row.ftaStatus ?? row.fta) === 'Failed' && <>{[row.ftaError?.code ?? row.ftaErrorCode, row.ftaError?.message ?? row.ftaErrorMessage].filter(Boolean).join(' · ')}
              {status !== 'Disconnected' && row.uuid && can('fta:retry') && <button type="button" className="tenant-link-button" onClick={() => open('retry', row)}>Retry FTA report only</button>}</>}</div> },
          { id: 'clock', label: '14-day clock', render: (row) => {
            const deadline = row.reportingDeadline ? Date.parse(row.reportingDeadline) : Date.parse(row.issuedAt ?? row.issued) + 14 * day
            if ((row.ftaStatus ?? row.fta) === 'Reported') return 'Reported'
            if (!Number.isFinite(deadline)) return '—'
            return deadline < Date.now() ? <strong className="form-error">Late</strong> : Math.ceil((deadline - Date.now()) / day) + ' days remaining'
          } },
        ]} />
      </>
      case 'billing': {
        const usage = tenant.usage
        const used = typeof usage?.sent === 'number' && typeof usage?.received === 'number' ? usage.sent + usage.received : null
        const limit = 100
        return <>
          <Facts values={[[ 'Plan', tenant.plan], ['Seats', tenant.billing?.seats], ['End-user TIN', tenant.tin], ['Sent', usage?.sent], ['Received', usage?.received], ['Reset on agreement anniversary', formatTenantDate(usage?.reset ?? usage?.resetDate)]]} />
          {used !== null && <label className="super-tenant-progress">Free services used: {used} of {limit}<progress value={Math.min(used, limit)} max={limit} /></label>}
          {used !== null && used >= limit * .8 && <p className="status-warning">{used >= limit ? 'Free allowance reached.' : 'At least 80% of the free allowance is used.'}</p>}
        </>
      }
      case 'certificates': return <DataTable className="tenant-table" rows={sectionRows('certificates').map(withKey)} label="Certificates" emptyMessage="No certificates are available." columns={[
        { id: 'type', label: 'Type', render: (row) => row.type ?? row.name }, { id: 'expires', label: 'Expiry Date', render: (row) => formatTenantDate(row.expiresAt ?? row.expires) },
        { id: 'status', label: 'Status', render: (row) => <TenantPill value={row.status} /> },
        { id: 'alert', label: 'Expiry alert', render: (row) => {
          const remaining = Math.ceil((Date.parse(row.expiresAt ?? row.expires) - Date.now()) / day)
          return remaining < 0 ? 'Expired' : remaining <= 7 ? '7-day alert' : remaining <= 30 ? '30-day alert' : remaining <= 90 ? '90-day alert' : '—'
        } },
      ]} />
      case 'audit': {
        const matching = sectionRows('audit').filter((event) => (!auditFilter.action || event.action === auditFilter.action) && String(event.actor ?? '').toLowerCase().includes(auditFilter.actor.toLowerCase().trim()))
        return <>
          <div className="tenant-filters"><label>Actor<input type="search" value={auditFilter.actor} onChange={(event) => setAuditFilter({ ...auditFilter, actor: event.target.value })} /></label><label>Action<select value={auditFilter.action} onChange={(event) => setAuditFilter({ ...auditFilter, action: event.target.value })}><option value="">All actions</option>{[...new Set(sectionRows('audit').map(({ action }) => action))].map((value) => <option key={value}>{value}</option>)}</select></label></div>
          <DataTable className="tenant-table" rows={matching.map(withKey)} label="Audit Log" emptyMessage="No audit events match the filters." columns={[
            { id: 'at', label: 'Date/Time', render: (row) => row.at && new Date(row.at).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' }) }, { id: 'actor', label: 'Actor' }, { id: 'action', label: 'Action' },
            { id: 'change', label: 'Before → After', render: (row) => [row.before, row.after].map((value) => typeof value === 'string' ? value : JSON.stringify(value ?? null)).join(' → ') }, { id: 'reason', label: 'Reason' },
          ]} />
        </>
      }
      default: return null
    }
  }

  const field = (name, label, value, type = 'text', required = false) => <label>{label}<input name={name} defaultValue={value ?? ''} type={type} required={required} maxLength={254} /></label>

  return <div className="tenants-view tenant-record super-tenants">
    <Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to tenants</Link>
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    <header className="panel tenant-record-header"><div className="tenant-record-title"><div><h1>{tenant.legalName ?? tenant.name}</h1><TenantPill value={status} /></div><div className="tenant-actions">{editable && <button className="tenant-secondary" type="button" onClick={() => open('edit')}>Edit Tenant</button>}{canResend && <button className="tenant-secondary" type="button" onClick={() => open('resend')}>Resend Invite</button>}{actions}</div></div>
      {preview && <Facts values={[[ 'Tenant ID', tenant.id], ['Tenant type', companyType(tenant)], ['Parent company', parent ? <Link to={tenantBase + '/' + encodeURIComponent(parent.id)} state={{ listUrl: back }}>{companyName(parent)}</Link> : undefined]]} />}
      {<Facts values={[[ 'Participant ID', participant], ['TIN', tenant.tin], ['TRN', tenant.trn], ['Emirate', tenant.emirate], ['Joined date', formatTenantDate(tenant.joinedAt ?? tenant.joined)], ['Grant status', <TenantPill value={grant?.status ?? tenant.grantStatus} />]]} />}</header>
    {preview && tenant.legalEntityId && hasApprovedApplication(tenant) && <nav className="tenant-actions" aria-label="Go-live readiness">
      <Link className="tenant-secondary" to={'/operations/go-live/' + encodeURIComponent(tenant.id)}>Go-Live readiness</Link>
    </nav>}
    <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs super-tenant-tabs" aria-label="Tenant detail sections">{visibleTabs.map(([id, label]) => <Link key={id} to={'?tab=' + id} state={{ listUrl: back }} aria-current={tab[0] === id ? 'page' : undefined}>{label}</Link>)}</nav>
      <label className="super-tenant-mobile-tabs">Tenant section<select value={tab[0]} onChange={(event) => setParams({ tab: event.target.value }, { state: { listUrl: back } })}>{!visibleTabs.some(([id]) => id === tab[0]) && <option value={tab[0]} disabled>{tab[1]}</option>}{visibleTabs.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <div className="tenant-record-content super-tenant-detail-content"><h2>{tab[1]}</h2>{sub.error ? <div className="tenant-message"><p role="alert">{sub.error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div> : listKey && !preview && !disconnected && !Array.isArray(tenant[listKey]) && !sub.data ? <div className="tenant-message" role="status">Loading... <span className="tenant-skeleton" /></div> : content()}</div>
    </section>
    {preview && dialog?.type === 'edit' && <TenantEditorDialog tenantId={tenant.id} close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'subsidiary' && <TenantInviteDialog initialType="Subsidiary" close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'status' && <TenantStatusConfirm row={tenant} preview={preview} actor={account?.name} targets={targets} close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog && !['status', 'edit', 'subsidiary'].includes(dialog.type) && <UserDialog title={titles[dialog.type]} label={dialog.type === 'invite' ? 'Send Invite' : 'Confirm'} busy={busy} error={failure} close={() => setDialog(null)} submit={submit}>
      {dialog.type === 'status' && <><p>Current status: <TenantPill value={status} /></p><label>New status<select name="status" required defaultValue=""><option value="">Select status</option>{targets.map((value) => <option key={value}>{value}</option>)}</select></label></>}
      {dialog.type === 'branch' && <>{field('name', 'Branch name', '', 'text', true)}{field('code', 'Code')}{field('location', 'Address', '', 'text', true)}{field('city', 'City', '', 'text', true)}<label>Emirate<select name="emirate" required defaultValue=""><option value="">Select emirate</option>{emirates.map((value) => <option key={value}>{value}</option>)}</select></label>{field('contact', 'Contact person')}{field('phone', 'Contact number', '', 'tel')}<p>A branch uses the parent's Participant ID. No separate TIN, no separate Peppol ID, no separate tenant.</p></>}
      {dialog.type === 'resend' && <p>{companyName(tenant)}</p>}
      {dialog.type === 'invite' && field('email', 'Email', '', 'email', true)}
      {dialog.type === 'grant' && <p className="status-warning">Revoking the grant disconnects this tenant.</p>}
      {dialog.type === 'retry' && <p>Retry only the FTA report for {dialog.row.uuid}. Invoice delivery stays unchanged.</p>}
      {reasons.has(dialog.type) && <label>Reason<textarea name="reason" required rows={3} maxLength={500} /></label>}
    </UserDialog>}
  </div>
}
