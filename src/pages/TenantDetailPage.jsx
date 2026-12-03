import UserDirectory from '../features/users/UserDirectory.jsx'
import { useState } from 'react'
import { ArrowLeft, Lock, Pencil } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import AuditTable from '../features/users/AuditTable.jsx'
import { demoAuditRows } from '../features/users/demoAudit.js'
import { auditDenied } from '../features/users/auditModel.js'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { userScope } from '../features/users/UserAdminControls.jsx'
import { useUserData } from '../features/users/useUserData.js'
import { readManagedAccount } from '../features/users/api.js'
import { emirates, formatTenantDate } from '../features/tenants/model.js'
import { tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, resourceRows, tenantAction, tenantApi, tenantDisplayStatus, useTenantResource } from '../features/tenants/tenantFlowData.js'
import TenantInviteDialog from '../features/tenants/TenantInviteDialog.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { TenantEditorDialog } from '../features/tenants/TenantEditor.jsx'
import PreviewTenantPanels from '../features/tenants/PreviewTenantPanels.jsx'
import { TenantStatusConfirm, TenantStatusControl } from '../features/tenants/TenantStatusControl.jsx'
import FreeQuotaCard from '../features/billing/FreeQuotaCard.jsx'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { activatePreviewPlan, readCommercial } from '../features/billing/commercialPreview.js'
import { accountOverage, billingUrl, freeQuota, money, tenantCommercial, usageRows } from '../features/billing/commercialModel.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { tddEvidence, tddHelp } from '../features/invoices/ftaModel.js'
import { ftaIncomplete, normalizeInvoice, invoiceDetailsPath, invoiceId } from '../features/invoices/invoiceMonitoring.js'
import { approved as hasApprovedApplication } from '../features/tenants/readinessModel.js'
import { canEditTenant, companyName, companyType, managedStatusTargets, previewTargets } from '../features/tenants/tenantDirectoryModel.js'
import '../styles/tenants.css'
import '../styles/superAdminTenants.css'
import '../styles/tenantDirectory.css'

const tabs = [['overview', 'Overview'], ['organization', 'Organization Profile'], ['tax', 'Tax & Peppol'], ['users', 'Users'], ['invoices', 'Invoices'], ['billing', 'Quota & Billing'], ['certificates', 'Certificates'], ['audit', 'Audit Log']]
const aliases = { company: 'organization', structure: 'organization', locations: 'organization', branches: 'organization', documents: 'organization', 'legal-tax': 'tax', grant: 'tax', peppol: 'tax', activity: 'audit' }
const day = 86400000
const withKey = (row, index) => ({ ...row, id: row.id ?? row.uuid ?? index })
const reasons = new Set(['status', 'grant'])
const titles = { status: 'Change Status', grant: 'Revoke Grant', branch: 'Add Branch', resend: 'Resend Invite' }
const contacts = ['Billing', 'Technical', 'Compliance']

function LockedField({ label, value, hint }) {
  return <label className="tenant-locked-field">{label}<span><Lock size={14} aria-hidden="true" /><input readOnly value={value || '—'} /></span>{hint && <small>{hint}</small>}</label>
}

function Facts({ values, omitMissing = false }) {
  const visible = omitMissing ? values.filter(([, value]) => value != null && value !== '' && value !== '—') : values
  return <dl className="tenant-facts">{visible.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === '' ? '—' : value ?? '—'}</dd></div>)}</dl>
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
  const reportingRetries = useReportingRetries()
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
  const tenantAudit = useUserData(!preview && tenant && tab[0] === 'audit' && can('audit:view') ? 'audit-logs/tenant' + userScope(tenantId) : null, revision)
  const tenantUsers = useUserData(tenant && tab[0] === 'overview' && can('users:view') ? 'users' + userScope(tenantId) : null)

  const direction = params.get('direction') === 'AP' ? 'AP' : 'AR'
  const listKey = { invoices: 'invoiceRecords', certificates: 'certificates' }[tab[0]]
  const disconnected = tenant && tenantDisplayStatus(tenant) === 'Disconnected'
  const sub = useTenantResource(!preview && tenant && !disconnected && listKey && (tab[0] === 'invoices' || !Array.isArray(tenant[listKey])) ? tenantApi(tenantId) + '/' + tab[0] + (tab[0] === 'invoices' ? '?direction=' + direction : '') : null, revision)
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
  const canApprove = ['In Onboarding', 'Pending Approval'].includes(status) && can('tenants:approve')
  const targets = preview ? previewTargets(tenant) : managedStatusTargets(status,can)
  const open = (type, row, initialStatus) => { setFailure(''); setDialog({ type, row, initialStatus }) }

  async function submit(event) {
    event.preventDefault()
    if (busy || disconnected) return
    const type = dialog.type
    const data = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    if (reasons.has(type) && !data.reason) { setFailure('Enter a reason.'); return }
    if (type === 'choose-plan') {
      try { activatePreviewPlan(tenant,data.plan);setDialog(null);setNotice('Test subscription activated. Invite users from the Users tab.');setParams({tab:'users'},{state}) }
      catch (problem) { setFailure(problem.message) }
      return
    }
    if (type === 'status' && !targets.includes(data.status)) { setFailure('Select an available status.'); return }
    setBusy(true)
    try {
      await tenantAction(tenantId, type, { ...data, actor: account?.name })
      setDialog(null)
      refresh((value) => value + 1)
      setNotice({ status: 'Tenant status updated.', grant: 'Grant revoked.', branch: 'Branch added.', resend: 'Invitation recorded in this browser.' }[type])
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }

  const branchesList = <><p className="tenant-muted">Branch — uses parent Participant ID.</p><ul className="super-tenant-units">{branches.map((branch, index) => <li key={branch.id ?? index}>{branch.name}{branch.location && <small>{branch.location}</small>}</li>)}</ul>{branches.length === 0 && <p className="tenant-muted">No branches are recorded for this legal entity.</p>}</>
  const canResend = preview && tenant.status === 'Invited' && !disconnected
  const selectStatus = (next) => open('status', null, next)

  function content() {
    switch (tab[0]) {
      case 'overview': return <>
        {tenant.onboarding && <dl className="tenant-record-metrics"><div><dt>Onboarding checklist</dt><dd>{tenant.onboarding.status ?? 'Pending'}</dd></div></dl>}
        <dl className="tenant-record-metrics">{[['Account status', <TenantPill value={status} />], ['Usage This Month', tenant.invoicesThisMonth ?? tenant.invoices], ['Users', tenantUsers.data?.total], ['Onboarding status', tenant.stage]].filter(([, value]) => value != null).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {typeof tenant.onboardingProgress === 'number' && <label className="super-tenant-progress">Onboarding progress<progress max={100} value={tenant.onboardingProgress} /></label>}
      </>
      case 'organization': return <>
        <div className="user-admin-grid">
          <LockedField label="Legal name" value={tenant.legalName ?? tenant.name} /><LockedField label="TRN" value={tenant.trn} />
          <LockedField label="TIN" value={tenant.tin} /><LockedField label="Participant ID" value={participant} />
        </div>
        {active && <p className="tenant-muted super-tenant-lock"><Lock size={14} aria-hidden="true" /> Change needs platform approval</p>}
        <Facts omitMissing values={[[ 'Trade name', profile.tradeName], ['Trade licence', profile.licence ?? tenant.licence ?? profile.legalId], ['Trade licence expiry', formatTenantDate(profile.licenceExpiry)],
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
        <Facts values={[[ 'VAT registered', typeof tenant.vatRegistered === 'boolean' ? tenant.vatRegistered ? 'Yes' : 'No' : tenant.trn ? 'Yes' : 'Not registered'], ['TRN', tenant.trn], ['TIN', tenant.tin], ['Participant ID', participant || '—'], ['VAT effective date', formatTenantDate(tenant.vatEffective)], ['Verification', tenant.taxVerification], ['FTA Tax Group reference', tenant.vatGroup?.name], ['VAT Tax Group member', tenant.vatGroup?.member ? 'Yes' : tenant.vatGroup ? 'No' : undefined], ['Representative TRN', tenant.vatGroup?.representativeTrn], ['AE:FTA mandate', tenant.mandates?.fta], ['Peppol', participant ? 'Enabled' : tenant.mandates?.peppol ?? 'Not enabled'], ['SMP record', tenant.smp?.id], ['SMP record status', tenant.smp?.status ?? 'Not registered']]} />
        {tenant.vatGroup?.member && <p className="tenant-muted">Each member keeps its own TIN and Participant ID.</p>}
        {!participant && !tenant.smp?.status && <p className="tenant-muted">No Peppol or e-invoicing information is available for this tenant.</p>}
        <h3>Grant</h3>{grant ? <>
        <Facts values={[[ 'Grant ID', grant.grant_id ?? grant.id], ['Label', grant.label], ['Granted date', formatTenantDate(grant.createdAt ?? grant.created_at)], ['EmaraTax appointment date', formatTenantDate(grant.appointedAt)], ['External ID', grant.external_id ?? grant.externalId], ['Status', <TenantPill value={grant.status} />]]} />
        <h3>Scopes</h3>
        {grant.scopes?.length ? <ul className="super-tenant-scopes">{grant.scopes.map((scope) => <li className="tenant-status" key={scope}>{scope}</li>)}</ul> : <p className="tenant-muted">No scopes recorded.</p>}
        {grant.status === 'Active' && can('support:revoke_access') && <button type="button" className="tenant-secondary" onClick={() => open('grant')}>Revoke Grant</button>}
      </> : <p className="tenant-muted">Grant created when the business approves the app in EmaraTax.</p>}</>
      case 'users': return <UserDirectory tenant={{ id: tenantId, name: tenant.legalName ?? tenant.name }} />
      case 'invoices': {
        const allowed = can(direction === 'AR' ? 'invoices:view-sent' : 'invoices:view-received')
        const invoiceRows = !allowed ? [] : preview ? previewInvoiceRows(local,direction,tenantId,reportingRetries) :
          resourceRows(sub.data).filter(row => (!row.direction || row.direction === direction) && (!row.tenantId || row.tenantId === tenantId))
            .map(row => normalizeInvoice(row,direction,tenant))
        const usage = preview && readCommercial().usage.find(row => row.month === billingMonth && row.entityId === tenantId)
        const noRecords = usage && !previewInvoiceRows(local, null, tenantId, reportingRetries).length
        return <>
          {noRecords && <p className="tenant-muted">{(usage.ar + usage.ap).toLocaleString('en-AE')} usage documents this month. 0 e-invoice records in this demo.</p>}
          <div className="company-view-switch" aria-label="Invoice direction" role="group">{[['AR', 'AR (Sent)'], ['AP', 'AP (Received)']].map(([value, label])=><button key={value} type="button" aria-pressed={direction === value} onClick={() => setParams({ tab: 'invoices', direction: value }, { state })}>{label}</button>)}</div>
          {allowed ? <DataTable className="tenant-table" rows={invoiceRows.map(withKey)} label="Tenant invoices" emptyMessage="No invoices are available in this direction." columns={[
            { id: 'number', label: 'Invoice Number', render: row => <Link to={invoiceDetailsPath(row)} state={{ listUrl: tenantBase + '/' + encodeURIComponent(tenantId) + '?tab=invoices&direction=' + direction }}>{row.number ?? invoiceId(row)}</Link> },
            { id: 'partner', label: 'Buyer / Seller', render: row => (direction === 'AR' ? row.buyer?.name : row.supplier?.name) ?? row.partner },
            { id: 'issued', label: 'Date', render: row => formatTenantDate(row.issued) },
            { id: 'amount', label: 'Amount', render: row => [row.gross, row.currency].filter(value => value != null).join(' ') || '—' },
            { id: 'exchange', label: 'Peppol status', render: row => <TenantPill value={row.exchange} /> },
            { id: 'reporting', label: 'FTA / TDD status', render: row => <div className="super-tenant-invoice-status"><TenantPill value={row.reporting} />
              {row.reporting === 'Rejected' && <small>{tddEvidence(row).error}</small>}
              {row.reporting === 'Not reported' && <small>{tddHelp['Not reported']}</small>}
              {ftaIncomplete(row) && <small>Invoice incomplete — FTA reporting pending</small>}</div> },
          ]} /> : <p className="form-error" role="alert">You do not have access to these invoices.</p>}
        </>
      }
      case 'billing': {
        const data = preview ? readCommercial() : null
        const { subscription, plan, account: billingAccount } = data ? tenantCommercial(data, tenantId) : { subscription: tenant.subscription, plan: tenant.subscription?.plan }
        const usage = data ? usageRows(data, [tenant], billingMonth, false).find((row) => row.entityId === tenantId) : tenant.usage
        const quota = data ? freeQuota(data, tenantId) : tenant.freeQuota
        const against = (value, max) => value == null || !Number.isFinite(max) ? undefined : value + ' / ' + max
        const groupUsage = data ? accountOverage(data,billingAccount,plan,billingMonth) : null
        const rate = subscription?.rate ?? plan?.price
        return <>
          <div className="panel billing-panel"><h3>Plan</h3><p>{[plan?.name ?? subscription?.planName, rate != null && money(rate, plan?.currency), subscription?.cycle ?? plan?.cycle].filter(Boolean).join(' · ') || 'Not available — check subscription'}</p>
            {!subscription && preview && active && <button type="button" className="tenant-primary" onClick={()=>open('choose-plan')}>Choose plan</button>}
            {subscription?.id && <Link className="tenant-link-button" to={billingUrl('billing-subscriptions', subscription.id)}>View subscription</Link>}
            {preview && plan && <div className="tenant-actions">{[['erp','ERP & SFTP'],['webhook','Webhooks']].map(([key,name])=><Link className="tenant-link-button" key={key} to={'/operations/integrations?'+new URLSearchParams({tenant:tenantId,typeTab:key})}>{name} plan access</Link>)}</div>}
          </div>
          {tenant.tin ? <FreeQuotaCard quota={quota} /> : <section className="panel tenant-record-content"><h3>Free quota</h3><p>No TIN verified — free quota not available</p><p>Reset date · —</p></section>}
          <Facts values={[[ 'Seats', against(usage?.totals?.users ?? usage?.users ?? tenant.billing?.seats, plan?.users)],
            ['Usage This Month', usage?.totals?.invoices], ['Sent documents this period', usage?.ar ?? usage?.sent], ['Received documents this period', usage?.ap ?? usage?.received],
            ['Storage used / limit (GB)', against(usage?.storage, plan?.storage)], ['Next billing date', formatTenantDate(subscription?.renewal)],
            ['Subscription status', <TenantPill value={subscription?.status} />]]} />
          {!usage && <p className="tenant-muted">Not available — check subscription</p>}
          {billingAccount?.model==='Group Billing' && groupUsage && <p className="tenant-muted">Group limit applies to the billing account ({groupUsage.total.toLocaleString('en-AE')}/{groupUsage.limit.toLocaleString('en-AE')}).</p>}
          {usage?.status === 'Near limit' && <p className="status-warning">Near limit. Receiving continues.</p>}
          {usage?.status === 'Over limit' && <p className="form-error">Over limit. Receiving continues.</p>}
          {(groupUsage?.excess > 0 || Number.isFinite(usage?.caps?.invoices) && usage.totals.invoices >= usage.caps.invoices) && <p className="form-error">Monthly sending limit reached. Receiving continues.</p>}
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
        if (!can('audit:view')) return <p className="form-error" role="alert">{auditDenied}</p>
        const localAudit = preview ? demoAuditRows([tenant], previewInvoiceRows(local, null, tenantId, reportingRetries)).filter(event => event.tenantId === tenantId) : []
        const events = [...new Map([...(tenantAudit.data ?? []), ...localAudit].map(event => [event.id, event])).values()]
          .sort((a,b) => Date.parse(b.at) - Date.parse(a.at))
        const matching = events.filter(event => (!auditFilter.action || event.action === auditFilter.action) &&
          [event.actor, event.actorEmail].some(value => value?.toLowerCase().includes(auditFilter.actor.toLowerCase().trim())))
        return <>
          <div className="tenant-filters"><label>Actor<input type="search" value={auditFilter.actor} onChange={event => setAuditFilter({ ...auditFilter, actor: event.target.value })} /></label>
            <label>Action<select value={auditFilter.action} onChange={event => setAuditFilter({ ...auditFilter, action: event.target.value })}>
              <option value="">All actions</option>{[...new Set(events.map(event => event.action))].map(value => <option key={value}>{value}</option>)}
            </select></label></div>
          {!preview && !tenantAudit.data ? <p className={tenantAudit.error ? 'form-error' : 'tenant-muted'} role={tenantAudit.error ? 'alert' : 'status'}>{tenantAudit.error || 'Loading audit logs…'}</p>
            : <AuditTable key={tenantId} scope="tenant" label="Tenant audit log" rows={matching} emptyMessage="No records yet" paginate details />}
        </>
      }
      default: return null
    }
  }

  const field = (name, label, value, type = 'text', required = false) => <label>{label}<input name={name} defaultValue={value ?? ''} type={type} required={required} maxLength={254} /></label>

  return <div className="tenants-view tenant-directory tenant-record super-tenants">
    <Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to tenants</Link>
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    <header className="panel tenant-record-header"><div className="tenant-record-title"><div><h1>{tenant.legalName ?? tenant.name}</h1><TenantStatusControl row={tenant} targets={targets} select={selectStatus} /></div><div className="tenant-actions">{canEditTenant(tenant, preview) && <button className="tenant-secondary" type="button" onClick={() => open('edit')}><Pencil size={15} aria-hidden="true" /> Edit Tenant</button>}{canResend && <button className="tenant-secondary" type="button" onClick={() => open('resend')}>Resend Invite</button>}{canApprove && <button className="tenant-primary" type="button" onClick={() => open('approve')}>Approve</button>}<TenantStatusControl row={tenant} targets={targets} select={selectStatus} labeled /></div></div>
      {preview && <Facts values={[[ 'Tenant ID', tenant.id], ['Tenant type', companyType(tenant)], ['Parent company', parent ? <Link to={tenantBase + '/' + encodeURIComponent(parent.id)} state={{ listUrl: back }}>{companyName(parent)}</Link> : undefined]]} />}
      {<Facts values={[[ 'Participant ID', participant], ['TIN', tenant.tin], ['TRN', tenant.trn], ['Emirate', tenant.emirate], ['Joined date', formatTenantDate(tenant.joinedAt ?? tenant.joined)], ['Grant status', <TenantPill value={grant?.status ?? tenant.grantStatus} />]]} />}</header>
    {preview && tenant.legalEntityId && hasApprovedApplication(tenant) && <nav className="tenant-actions" aria-label="Go-live readiness">
      <Link className="tenant-secondary" to={'/operations/go-live/' + encodeURIComponent(tenant.id)}>Go-Live readiness</Link>
    </nav>}
    <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs super-tenant-tabs" aria-label="Tenant detail sections">{visibleTabs.map(([id, label]) => <Link key={id} to={'?tab=' + id} state={{ listUrl: back }} aria-current={tab[0] === id ? 'page' : undefined}>{label}</Link>)}</nav>
      <label className="super-tenant-mobile-tabs">Tenant section<select value={tab[0]} onChange={(event) => setParams({ tab: event.target.value }, { state: { listUrl: back } })}>{!visibleTabs.some(([id]) => id === tab[0]) && <option value={tab[0]} disabled>{tab[1]}</option>}{visibleTabs.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <div className="tenant-record-content super-tenant-detail-content"><h2>{tab[1]}</h2>{sub.error ? <div className="tenant-message"><p role="alert">{sub.error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div> : listKey && !preview && !disconnected && (tab[0] === 'invoices' || !Array.isArray(tenant[listKey])) && !sub.data ? <div className="tenant-message" role="status">Loading... <span className="tenant-skeleton" /></div> : content()}</div>
    </section>
    {preview && dialog?.type === 'edit' && <TenantEditorDialog tenantId={tenant.id} close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'subsidiary' && <TenantInviteDialog initialType="Subsidiary" close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'status' && <TenantStatusConfirm row={tenant} preview={preview} actor={account?.name} targets={targets} initialStatus={dialog.initialStatus} close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'approve' && <TenantStatusConfirm row={tenant} preview={preview} actor={account?.name} title="Approve Tenant" targets={['Active']} initialStatus="Active" fixedStatus close={() => setDialog(null)} saved={message => { setDialog(null); setNotice(message); refresh(value => value + 1) }} commit={async (status, reason) => { await tenantAction(tenantId, preview ? 'approve' : 'status', { status, reason, actor: account?.name }); setDialog(null); setNotice('Tenant approved.'); refresh(value => value + 1) }} />}
    {dialog && !['status', 'approve', 'edit', 'subsidiary'].includes(dialog.type) && <UserDialog title={dialog.type==='choose-plan'?'Choose plan':titles[dialog.type]} label="Confirm" busy={busy} error={failure} close={() => setDialog(null)} submit={submit}>
      {dialog.type === 'status' && <><p>Current status: <TenantPill value={status} /></p><label>New status<select name="status" required defaultValue=""><option value="">Select status</option>{targets.map((value) => <option key={value}>{value}</option>)}</select></label></>}
      {dialog.type === 'choose-plan' && <><label>Plan<select name="plan" required defaultValue=""><option value="">Select a plan</option>{readCommercial().plans.filter(row=>['START','GROUP'].includes(row.code)&&row.status==='Active').map(row=><option key={row.id} value={row.id}>{row.name} · {money(row.price,row.currency)} {row.cycle}</option>)}</select></label><p className="tenant-muted">Test activation. Payment is not collected.</p></>}
      {dialog.type === 'branch' && <>{field('name', 'Branch name', '', 'text', true)}{field('code', 'Code')}{field('location', 'Address', '', 'text', true)}{field('city', 'City', '', 'text', true)}<label>Emirate<select name="emirate" required defaultValue=""><option value="">Select emirate</option>{emirates.map((value) => <option key={value}>{value}</option>)}</select></label>{field('contact', 'Contact person')}{field('phone', 'Contact number', '', 'tel')}<p>A branch uses the parent's Participant ID. No separate TIN, no separate Peppol ID, no separate tenant.</p></>}
      {dialog.type === 'resend' && <p>{companyName(tenant)}</p>}
      {dialog.type === 'grant' && <p className="status-warning">Revoking the grant disconnects this tenant.</p>}
      {reasons.has(dialog.type) && <label>Reason<textarea name="reason" required rows={3} maxLength={500} /></label>}
    </UserDialog>}
  </div>
}
