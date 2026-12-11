import UserDirectory from '../features/users/UserDirectory.jsx'
import { useState } from 'react'
import { ArrowLeft, ExternalLink, Pencil } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import AuditTable from '../features/users/AuditTable.jsx'
import { demoAuditRows } from '../features/users/demoAudit.js'
import { auditDenied, auditTime } from '../features/users/auditModel.js'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { userScope } from '../features/users/UserAdminControls.jsx'
import { useUserData } from '../features/users/useUserData.js'
import { readManagedAccount } from '../features/users/api.js'
import { formatTenantDate } from '../features/tenants/model.js'
import { changeLocalTenant, tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, resourceRows, tenantAction, tenantApi, tenantDisplayStatus, tenantsApi, useTenantResource, tenantDisplayId } from '../features/tenants/tenantFlowData.js'
import TenantOnboardingProgress from '../features/tenants/TenantOnboardingProgress.jsx'
import { TenantRowMenu } from '../features/tenants/TenantRowMenu.jsx'
import GroupEntitiesTab from '../features/tenants/GroupEntitiesTab.jsx'
import VatTaxGroupCard from '../features/tenants/VatTaxGroupCard.jsx'
import { TrnValue } from '../features/tenants/TaxGroupCells.jsx'
import { groupTrnOf, taxGroupRecord, vatTrnOf } from '../features/tenants/taxGroup.js'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { TenantEditorDialog } from '../features/tenants/TenantEditor.jsx'
import { CopyValue, DetailCard, DetailFacts, TenantRecordTable, UsageBar } from '../features/tenants/TenantDetailCards.jsx'
import { TenantStatusConfirm } from '../features/tenants/TenantStatusControl.jsx'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { activatePreviewPlan, readCommercial } from '../features/billing/commercialPreview.js'
import { accountOverage, billingUrl, freeQuota, money, tenantCommercial, usageRows } from '../features/billing/commercialModel.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import TenantInvoiceTable from '../features/invoices/TenantInvoiceTable.jsx'
import { normalizeInvoice } from '../features/invoices/invoiceMonitoring.js'
import { canEditTenant, companyName, companyType, managedStatusTargets, previewTargets } from '../features/tenants/tenantDirectoryModel.js'
import '../styles/tenants.css'
import '../styles/superAdminTenants.css'
import '../styles/tenantDirectory.css'
import '../styles/tenantDetailDesign.css'

const tabs = [['overview', 'Overview'], ['organization', 'Organization Profile'], ['tax', 'Tax & Peppol'], ['users', 'Users'], ['invoices', 'Invoices'], ['billing', 'Quota & Billing'], ['certificates', 'Certificates'], ['audit', 'Audit Log']]
const entitiesTab = ['entities', 'Group Entities']
const aliases = { company: 'organization', structure: 'organization', locations: 'organization', branches: 'organization', documents: 'organization', 'legal-tax': 'tax', grant: 'tax', peppol: 'tax', activity: 'audit' }
const reasons = new Set(['status', 'grant', 'delete-branch'])
const titles = { status: 'Change Status', grant: 'Revoke Grant', branch: 'Add Branch', document: 'Upload Document', 'edit-document': 'Edit Document', 'delete-document': 'Delete Document', 'delete-branch': 'Delete Branch' }
function FilterSelect({ label, value, change, options }) {
  return <label>{label}<select value={value} onChange={event => change(event.target.value)}><option value="">All</option>{options.filter(Boolean).map(item => <option key={item}>{item}</option>)}</select></label>
}
function DateFilters({ filters, update }) {
  return <>{[['from', 'From'], ['to', 'To']].map(([key, label]) => <label key={key}>{label}<input type="date" value={filters[key]} onChange={event => update({ ...filters, [key]: event.target.value })} /></label>)}</>
}
function dateInRange(date, { from, to }) {
  const value = String(date ?? '').slice(0, 10)
  return (!from || value >= from) && (!to || value && value <= to)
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
  const [auditFilter, setAuditFilter] = useState({ action: '', q: '', from: '', to: '' })
  const [invoiceFilter, setInvoiceFilter] = useState({ status: '', fta: '', q: '', from: '', to: '' })
  const requested = params.get('tab')
  const selected = aliases[requested] ?? requested
  const tabList = taxGroupRecord(tenant) ? [...tabs.slice(0, 3), entitiesTab, ...tabs.slice(3)] : tabs
  const tab = tabList.find(([id]) => id === selected) ?? tabList[0]
  const back = state?.listUrl ?? tenantBase
  const groupTrnQuery = taxGroupRecord(tenant)?.trn
  const groupList = useTenantResource(!preview && groupTrnQuery && ['tax', 'entities'].includes(tab[0]) ? tenantsApi + '?' + new URLSearchParams({ groupTrn: groupTrnQuery, limit: '50' }) : null, revision)
  const tenantAudit = useUserData(!preview && tenant && ['audit', 'overview'].includes(tab[0]) && can('audit:view') ? 'audit-logs/tenant' + userScope(tenantId) : null, revision)

  const direction = params.get('direction') === 'AP' ? 'AP' : 'AR'
  const listKey = tab[0] === 'invoices' && !tenant?.grant && !tenant?.grantStatus ? undefined : { invoices: 'invoiceRecords', certificates: 'certificates' }[tab[0]]
  const disconnected = tenant && tenantDisplayStatus(tenant) === 'Disconnected'
  const sub = useTenantResource(!preview && tenant && !disconnected && listKey && (tab[0] === 'invoices' || !Array.isArray(tenant[listKey])) ? tenantApi(tenantId) + '/' + tab[0] + (tab[0] === 'invoices' ? '?direction=' + direction : '') : null, revision)
  const sectionRows = key => tenant[key] ?? resourceRows(sub.data)
  if (!tenant) return <div className="tenants-view"><Link className="tenant-back" to={back}><ArrowLeft size={15} /> Back to tenants</Link>
    {response.error ? <div className="tenant-message"><p role="alert">{[401, 403].includes(response.error.status) ? 'Not authorised' : response.error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div> :
      <p className="tenant-message" role={preview || !validId ? 'alert' : 'status'}>{preview || !validId ? 'Tenant not found.' : 'Loading tenant...'}</p>}
  </div>
  const profile = tenant.profile ?? {}
  const grant = tenant.grant ?? (tenant.grantStatus && { status: tenant.grantStatus })
  const branches = tenant.branches ?? []
  const participant = tenant.participantId ?? tenant.participant
  const status = tenantDisplayStatus(tenant)
  const editable = preview && !['Archived', 'Disconnected'].includes(status)
  const active = status === 'Active'
  const commercial = preview ? readCommercial() : null
  const { plan, subscription, account: billingAccount } = commercial ? tenantCommercial(commercial, tenantId) : { plan: tenant.subscription?.plan, subscription: tenant.subscription, account: tenant.billingAccount }
  const usage = commercial ? usageRows(commercial, [tenant], billingMonth, false).find(row => row.entityId === tenantId) : tenant.usage
  const quota = commercial ? freeQuota(commercial, tenantId) : tenant.freeQuota
  const activity = preview && can('audit:view') ? demoAuditRows([tenant], previewInvoiceRows(local, null, tenantId, reportingRetries)).filter(event => event.tenantId === tenantId) : resourceRows(tenantAudit.data)
  const choose = grant?.status === 'Active' && !plan && (preview && active ? <button type="button" className="tenant-primary" onClick={() => open('choose-plan')}>Choose Plan</button> : <Link className="tenant-secondary" to={billingUrl('billing-subscriptions')}>Choose Plan</Link>)
  const canApprove = status === 'Pending Approval' && grant?.status === 'Active' && can('tenants:approve')
  const targets = preview ? previewTargets(tenant) : managedStatusTargets(status,can)
  const open = (type, row, initialStatus) => { setFailure(''); setDialog({ type, row, initialStatus }) }

  async function submit(event) {
    event.preventDefault()
    if (busy || disconnected) return
    const type = dialog.type
    const form = new FormData(event.currentTarget)
    const data = Object.fromEntries([...form].filter(([, value]) => typeof value === 'string').map(([key, value]) => [key, value.trim()]))
    if (reasons.has(type) && !data.reason) { setFailure('Enter a reason.'); return }
    if (type === 'choose-plan') {
      try { activatePreviewPlan(tenant,data.plan);setDialog(null);setNotice('Test subscription activated. Invite users from the Users tab.');setParams({tab:'users'},{state}) }
      catch (problem) { setFailure(problem.message) }
      return
    }
    if (type === 'status' && !targets.includes(data.status)) { setFailure('Select an available status.'); return }
    setBusy(true)
    try {
      if (type === 'document') {
        const file = form.get('file')
        if (!preview || !file?.size || file.size > 10 * 1024 * 1024 || !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)) throw new Error('Select a PDF, PNG or JPEG file up to 10 MB.')
        changeLocalTenant(tenantId, 'record-document', { name: file.name, type: file.type, size: file.size })
      } else if (type === 'branch' && preview) {
        const { row } = dialog
        changeLocalTenant(tenantId, 'save-branch', { ...data, branchId: row ? row.id ?? 'legacy-branch-' + branches.indexOf(row) : undefined, status: row?.status === 'Inactive' ? 'Inactive' : 'Active' })
      } else if (type === 'delete-branch' && preview) {
        changeLocalTenant(tenantId, type, { ...data, branchId: dialog.row.id ?? 'legacy-branch-' + branches.indexOf(dialog.row) })
      } else if (['edit-document', 'delete-document'].includes(type) && preview) {
        changeLocalTenant(tenantId, type, { ...data, documentId: dialog.row.id ?? 'legacy-document-' + (tenant.documents ?? []).indexOf(dialog.row) })
      } else await tenantAction(tenantId, type, { ...data, actor: account?.name })
      setDialog(null)
      refresh((value) => value + 1)
      setNotice({ status: 'Tenant status updated.', grant: 'Grant revoked.', branch: dialog.row ? 'Branch updated.' : 'Branch added.', document: 'Document metadata recorded in Test.', 'edit-document': 'Document updated.', 'delete-branch': 'Branch deleted.', 'delete-document': 'Document deleted.' }[type])
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }

  const selectStatus = (next) => open('status', null, next)

  function content() {
    switch (tab[0]) {
      case 'overview': return <div className="tenant-detail-grid tenant-detail-overview">
        <div className="tenant-detail-stack">
          <TenantOnboardingProgress tenant={tenant} grant={grant} plan={subscription?.status === 'Active'} />
          <DetailCard title="Recent Activity" action={<Link to="?tab=audit" state={{ listUrl: back }}>View all</Link>}>
            <DataTable className="tenant-table" label="Recent Activity" rows={activity.slice(0, 5)} emptyMessage="No records yet" columns={[
              { id: 'at', label: 'Time', render: row => auditTime(row.at) }, { id: 'actor', label: 'Actor' }, { id: 'action', label: 'Action' },
            ]} />
          </DetailCard>
        </div>
        <div className="tenant-detail-stack">
          <DetailCard title="Account Status"><DetailFacts values={[[ 'Status', <TenantPill value={status} />], ['Grant Status', grant ? <TenantPill value={grant.status} /> : 'No grant recorded'], ['Plan', plan?.name ?? 'No plan'], ...(status === 'Pending Approval' ? [['Group TRN (from EmaraTax)', groupTrnOf(tenant)]] : [])]} />{choose}</DetailCard>
          <DetailCard title="Quota Snapshot">{grant && plan ? <><UsageBar label="Invoice volume this month" used={usage?.totals?.invoices ?? usage?.invoices} limit={plan.invoices} />
            {quota ? <p>{quota.remaining} of {quota.limit} free left · resets {formatTenantDate(quota.reset)}</p> : <p className="tenant-detail-empty">No free quota recorded.</p>}</> : <p className="tenant-detail-empty">No quota recorded.</p>}</DetailCard>
          <DetailCard title="Quick Actions"><div className="tenant-detail-quick">
            <Link className="tenant-secondary" to="?tab=invoices" state={{ listUrl: back }}>View Invoices</Link>
            <Link className="tenant-secondary" to="?tab=billing" state={{ listUrl: back }}>View Billing</Link>
            {can('users:view') && grant?.status === 'Active' && plan && <Link className="tenant-secondary" to="?tab=users&invite=1" state={{ listUrl: back }}>Invite User</Link>}
            {targets.length > 0 && <button type="button" className="tenant-secondary" onClick={() => open('status')}>Change Status</button>}
          </div></DetailCard>
        </div>
      </div>
      case 'organization': return <div className="tenant-detail-grid">
        <DetailCard title="Company details"><DetailFacts values={[[ 'Trading name', profile.tradeName], ['Legal name', companyName(tenant)],
          ['Trade licence', profile.licence ?? tenant.licence ?? profile.legalId], ['Registration date', formatTenantDate(profile.registeredAt)], ['Website', profile.website],
          ['Industry', profile.industry], ['Size', profile.size], ['City', profile.city], ['Emirate', tenant.emirate], ['Business address', profile.address], ['Postal code', profile.postalCode]]} /></DetailCard>
        <div className="tenant-detail-stack"><DetailCard title="Contact"><DetailFacts values={[[ 'Primary contact', profile.contactName], ['Business email', profile.email ?? profile.contactEmail ?? tenant.contactEmail ?? tenant.email], ['Business phone', profile.phone], ['Fax', profile.fax]]} /></DetailCard>
          <TenantRecordTable kind="branches" rows={branches} {...(editable && { add: () => open('branch'), edit: row => open('branch', row), remove: row => open('delete-branch', row) })} /></div>
        <TenantRecordTable kind="documents" rows={tenant.documents ?? []} {...(editable && { add: () => open('document'), edit: row => open('edit-document', row), remove: row => open('delete-document', row) })} />
      </div>
      case 'tax': return <div className="tenant-detail-grid">
        <DetailCard title="Tax Identity"><DetailFacts values={[[ 'TRN', <><CopyValue value={vatTrnOf(tenant)} label="TRN" />{groupTrnOf(tenant) && <small className="tenant-trn-label">Group TRN</small>}</>], ['TIN', <CopyValue value={tenant.tin} label="TIN" />],
          ['Legal registration type', profile.legalType ?? tenant.legalType], ['VAT status', tenant.vatRegistered === false || !vatTrnOf(tenant) ? 'Not registered' : 'Registered']]} /></DetailCard>
        <div className="tenant-detail-stack">
          <DetailCard title="Peppol">{grant?.status !== 'Active' && <p className="tenant-muted">Peppol disabled until a Grant is active.</p>}
            <DetailFacts values={[[ 'Participant ID', <CopyValue value={grant?.status === 'Active' ? participant : null} label="Participant ID" />],
              ['Registration status', grant?.status === 'Active' ? <TenantPill value={participant ? 'Enabled' : 'Not registered'} /> : undefined],
              ['SMP registration ID', grant?.status === 'Active' ? tenant.smp?.id : undefined], ['Endpoint', grant?.status === 'Active' ? tenant.smp?.endpoint : undefined],
              ['Business code', grant?.status === 'Active' ? tenant.businessCode : undefined], ['Address', grant?.status === 'Active' ? profile.address : undefined]]} /></DetailCard>
          <DetailCard title="Grant">{grant ? <>
            <DetailFacts values={[[ 'Grant ID', grant.grant_id ?? grant.id], ['Grant Status', <TenantPill value={grant.status} />], ['Granted date', formatTenantDate(grant.createdAt ?? grant.created_at)], ['Source', 'EmaraTax appointment']]} />
            <div className="tenant-actions"><a className="tenant-secondary" href="https://eservices.tax.gov.ae/" target="_blank" rel="noreferrer">View in EmaraTax <ExternalLink size={14} aria-hidden="true" /></a>
              {grant.status === 'Active' && can('support:revoke_access') && <button type="button" className="tenant-secondary" onClick={() => open('grant')}>Revoke Grant</button>}</div>
          </> : <div className="tenant-detail-empty"><p>No grant recorded — this tenant cannot send, receive or report to FTA yet.</p></div>}</DetailCard>
        </div>
        <div className="tenant-detail-wide"><VatTaxGroupCard tenant={tenant} tenants={preview ? local : resourceRows(groupList.data)} listUrl={back} /></div>
      </div>
      case 'entities': return <GroupEntitiesTab tenant={tenant} tenants={preview ? local : resourceRows(groupList.data)} listUrl={back} />
      case 'users': return <DetailCard title="Users"><UserDirectory tenant={{ id: tenantId, name: companyName(tenant), status }} openInvite={params.get('invite') === '1'} /></DetailCard>
      case 'invoices': {
        const allowed = can(direction === 'AR' ? 'invoices:view-sent' : 'invoices:view-received')
        const rows = !grant || !allowed ? [] : preview ? previewInvoiceRows(local, direction, tenantId, reportingRetries) :
          resourceRows(sub.data).filter(row => (!row.direction || row.direction === direction) && (!row.tenantId || row.tenantId === tenantId)).map(row => normalizeInvoice(row, direction, tenant))
        const term = invoiceFilter.q.trim().toLowerCase()
        const filtered = rows.filter(row => dateInRange(row.issuedAt ?? row.issued, invoiceFilter) && (!invoiceFilter.status || row.exchange === invoiceFilter.status) &&
          (!invoiceFilter.fta || row.reporting === invoiceFilter.fta) && [row.number, row.buyer?.name, row.supplier?.name].some(value => String(value ?? '').toLowerCase().includes(term)))
        const totals = filtered.reduce((sums, row) => {
          if (row.currency && Number.isFinite(row.gross)) sums.set(row.currency, (sums.get(row.currency) ?? 0) + row.gross)
          return sums
        }, new Map())
        return <DetailCard title="Invoices" action={<div className="company-view-switch" aria-label="Invoice direction" role="group">
          {[['AR', 'Sent (AR)'], ['AP', 'Received (AP)']].map(([value, label]) => <button key={value} type="button" aria-pressed={direction === value} onClick={() => setParams({ tab: 'invoices', direction: value }, { state })}>{label}</button>)}</div>}>
          <div className="tenant-filters phase-tenant-filters">
            <AccessSearch label="Search invoices" value={invoiceFilter.q} change={q => setInvoiceFilter({ ...invoiceFilter, q })} />
            <FilterSelect label="Status" options={[...new Set(['Pending', 'Delivered', 'Failed', ...rows.map(row => row.exchange)])]} value={invoiceFilter.status} change={value => setInvoiceFilter({ ...invoiceFilter, status: value })} />
            <FilterSelect label="FTA" options={['Not reported', 'Reporting', 'Reported', 'Confirmed', 'Rejected', 'Withdrawn']} value={invoiceFilter.fta} change={value => setInvoiceFilter({ ...invoiceFilter, fta: value })} />
            <DateFilters filters={invoiceFilter} update={setInvoiceFilter} />
          </div>
          <p className="tenant-muted">{direction === 'AR' ? 'Sent' : 'Received'} {filtered.length}{[...totals].map(([currency, amount]) => ' · ' + money(amount, currency)).join('')}</p>
          {preview && usage?.totals?.invoices > 0 && !previewInvoiceRows(local, null, tenantId, reportingRetries).length && <p className="tenant-muted">{usage.totals.invoices.toLocaleString('en-AE')} usage documents this month. 0 e-invoice records in this demo.</p>}
          {allowed ? <TenantInvoiceTable label="Tenant invoices" rows={filtered} viewAction emptyMessage={rows.length ? 'No records match these filters.' : direction === 'AR' ? 'No sent invoices yet.' : 'No received invoices yet.'}
            listUrl={tenantBase + '/' + encodeURIComponent(tenantId) + '?tab=invoices&direction=' + direction} /> : <p className="form-error">You do not have access to these invoices.</p>}
        </DetailCard>
      }
      case 'billing': {
        const rate = subscription?.rate ?? plan?.price
        const href = billingUrl('billing-subscriptions', subscription?.id)
        const invoices = commercial?.invoices.filter(row => row.accountId === billingAccount?.id).sort((a, b) => String(b.issued).localeCompare(String(a.issued))).slice(0, 5) ?? []
        const groupUsage = commercial ? accountOverage(commercial, billingAccount, plan, billingMonth) : null
        return <div className="tenant-detail-grid">
          <div className="tenant-detail-stack">
            <DetailCard title="Quota">{!grant || !plan ? <><p className="tenant-detail-empty">{grant ? 'No plan — buy a plan to use the tenant portal' : 'No quota — 100 free services start only after the Grant is active.'}</p>{choose}</> : <>
              <p>{plan.name}{rate == null ? '' : ' · ' + money(rate, plan.currency)}{subscription?.cycle ? ' · ' + subscription.cycle : ''}</p>
              <UsageBar label="Invoice volume this month" used={usage?.totals?.invoices ?? usage?.invoices} limit={plan.invoices} />
              <UsageBar label="API calls" used={usage?.totals?.api ?? usage?.api} limit={plan.api} />
              <UsageBar label="Users" used={usage?.totals?.users ?? usage?.users ?? commercial?.seats?.[tenantId]} limit={plan.users} />
              <UsageBar label="Storage (GB)" used={usage?.totals?.storage ?? usage?.storage} limit={plan.storage} />
              {!usage && <Link to={href}>Not available — check subscription</Link>}
              {groupUsage && billingAccount?.model === 'Group Billing' && <p className="tenant-muted">Group billing account · {groupUsage.total.toLocaleString('en-AE')} / {groupUsage.limit.toLocaleString('en-AE')}</p>}
            </>}</DetailCard>
            {grant && <DetailCard title="Free quota">{quota ? <><p>{quota.remaining} of {quota.limit} free left · resets {formatTenantDate(quota.reset)}</p>
              <UsageBar label="100 free services per year (sent + received)" used={quota.used} limit={quota.limit} /></> : <p className="tenant-detail-empty">No free quota recorded.</p>}</DetailCard>}
          </div>
          <DetailCard title="Billing"><DetailFacts values={[[ 'Current subscription', <Link to={href}>{plan?.name ?? 'Not available — check subscription'}</Link>],
            ['Status', subscription && <TenantPill value={subscription.status} />], ['Next billing date', formatTenantDate(subscription?.renewal)],
            ['Price', rate == null ? undefined : money(rate, plan?.currency)], ['Billing account', billingAccount && <Link to={href}>{billingAccount.name}</Link>]]} />
            <h3>Recent ASP invoices</h3><DataTable className="tenant-table" label="Recent ASP invoices" rows={invoices} emptyMessage="No records yet" columns={[
              { id: 'number', label: 'Invoice' }, { id: 'issued', label: 'Period', render: row => formatTenantDate(row.issued) },
              { id: 'amount', label: 'Amount', render: row => money(row.amount, row.currency) }, { id: 'status', label: 'Status', render: row => <TenantPill value={row.status} /> },
              { id: 'actions', label: 'Actions', className: 'tenant-detail-action-cell', render: row => <Link to={billingUrl('billing-invoices', row.id)}>View</Link> },
            ]} /><Link to={billingUrl('billing-invoices')}>View all</Link></DetailCard>
        </div>
      }
      case 'certificates': return <TenantRecordTable kind="certificates" rows={sectionRows('certificates')} add={can('tenants:update') ? () => open('certificate') : undefined} />
      case 'audit': {
        if (!can('audit:view')) return <DetailCard title="Audit Log"><p className="form-error" role="alert">{auditDenied}</p></DetailCard>
        const term = auditFilter.q.trim().toLowerCase()
        const matching = activity.filter(event => (!auditFilter.action || event.action === auditFilter.action) && dateInRange(event.at, auditFilter) &&
          [event.actor, event.actorEmail, event.action, event.tenant].some(value => String(value ?? '').toLowerCase().includes(term)))
        return <DetailCard title="Audit Log"><div className="tenant-filters phase-tenant-filters">
          <AccessSearch label="Search audit log" value={auditFilter.q} change={q => setAuditFilter({ ...auditFilter, q })} />
          <FilterSelect label="Action" options={[...new Set(activity.map(event => event.action))]} value={auditFilter.action} change={value => setAuditFilter({ ...auditFilter, action: value })} />
          <DateFilters filters={auditFilter} update={setAuditFilter} /></div>
          {!preview && !tenantAudit.data ? <p role={tenantAudit.error ? 'alert' : 'status'}>{tenantAudit.error || 'Loading audit logs…'}</p>
            : <AuditTable scope="tenant-detail" label="Tenant audit log" rows={matching} emptyMessage={activity.length ? 'No records yet' : 'No audit events yet.'} paginate details />}
        </DetailCard>
      }
      default: return null
    }
  }

  return <div className="tenants-view tenant-directory super-tenants tenant-detail-design">
    <Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to tenants</Link>
    <header className="tenant-detail-header">
      <div><div className="tenant-detail-name"><h1>{companyName(tenant)}</h1><TenantPill value={status} />{taxGroupRecord(tenant) && <span className="tenant-group-badge">{taxGroupRecord(tenant).representativeId === tenantId ? 'Tax Group' : 'Group member'} · {taxGroupRecord(tenant).name || 'VAT Tax Group'}</span>}</div>
        <p className="tenant-detail-id">Tenant ID: {tenantDisplayId(tenant)}</p>
      </div>
      <div className="tenant-detail-actions">
        {canEditTenant(tenant, can('tenants:edit')) && <button className="tenant-secondary" type="button" onClick={() => open('edit')}><Pencil size={15} aria-hidden="true" /> Edit Tenant</button>}
        <TenantRowMenu row={tenant} href={tenantBase + '/' + encodeURIComponent(tenantId)} state={{ listUrl: back }} targets={targets}
          onStatus={selectStatus} />
        {canApprove && <button className="tenant-primary" type="button" onClick={() => open('approve')}>Approve</button>}
      </div>
    </header>
    <dl className="panel tenant-detail-summary">{[
      ['Tax Group', taxGroupRecord(tenant) ? <>{taxGroupRecord(tenant).name || 'VAT Tax Group'}<small className="tenant-trn-label">{taxGroupRecord(tenant).representativeId === tenantId ? 'Representative' : 'Member'}</small></> : 'Individual'],
      ['Tenant Type', companyType(tenant) === 'Subsidiary' ? 'Subsidiary' : local.some(row => row.parentId === tenantId) || tenant.hasSubsidiaries ? 'Parent' : 'Standalone'],
      ['Participant ID', taxGroupRecord(tenant)?.representativeId === tenantId ? 'Per entity' : participant], ['TIN', tenant.tin], ['TRN', <TrnValue tenant={tenant} />], ['Joined Date', formatTenantDate(tenant.joinedAt ?? tenant.joined)],
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
    <nav className="panel tenant-detail-tabs super-tenant-tabs" aria-label="Tenant detail sections">{tabList.map(([id, label]) =>
      <Link key={id} to={'?tab=' + id} state={{ listUrl: back }} aria-current={tab[0] === id ? 'page' : undefined}>{label}</Link>)}</nav>
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    {status === 'Suspended' && <p className="status-warning">Tenant suspended — sending, receiving and FTA reporting are disabled until it is reactivated.</p>}
    {status === 'Archived' && <p className="status-warning">Tenant archived — read-only. It no longer sends, receives or reports to FTA.</p>}
    {disconnected && <p className="status-warning">Grant revoked — tenant disconnected. Re-appoint in EmaraTax to reconnect.</p>}
    <div className="tenant-detail-pane">{sub.error ? <DetailCard title={tab[1]}><p role="alert">{sub.error.message}</p>
      <button type="button" className="tenant-secondary" onClick={() => refresh(value => value + 1)}>Retry</button></DetailCard> : listKey && !preview && !disconnected && (tab[0] === 'invoices' || !Array.isArray(tenant[listKey])) && !sub.data ? <p role="status">Loading…</p> : content()}</div>
    {dialog?.type === 'edit' && <TenantEditorDialog tenantId={tenantId} providedTenant={tenant} close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'status' && <TenantStatusConfirm row={tenant} preview={preview} actor={account?.name} targets={targets} initialStatus={dialog.initialStatus} close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message); refresh((value) => value + 1) }} />}
    {dialog?.type === 'approve' && <TenantStatusConfirm row={tenant} preview={preview} actor={account?.name} title="Approve Tenant" targets={['Active']} initialStatus="Active" fixedStatus close={() => setDialog(null)} saved={message => { setDialog(null); setNotice(message); refresh(value => value + 1) }} commit={async (status, reason) => { await tenantAction(tenantId, preview ? 'approve' : 'status', { status, reason, actor: account?.name }); setDialog(null); setNotice('Tenant approved.'); refresh(value => value + 1) }} />}
    {dialog?.type === 'certificate' && <UserDialog title="Upload Certificate" label="Save" submitDisabled showClose close={() => setDialog(null)} submit={event => event.preventDefault()}>
      <label>Certificate name<input required maxLength={120} /></label><label>File<input type="file" required /></label><label>Expiry date<input type="date" required /></label>
      <p className="tenant-muted">Certificate uploads require a connected backend.</p>
    </UserDialog>}
    {dialog && !['status', 'approve', 'edit', 'subsidiary', 'certificate'].includes(dialog.type) && <UserDialog title={dialog.type === 'choose-plan' ? 'Choose plan' : dialog.type === 'branch' && dialog.row ? 'Edit Branch' : titles[dialog.type]} label={dialog.type.startsWith('delete-') ? 'Delete' : dialog.type === 'branch' || dialog.type === 'edit-document' ? 'Save' : 'Confirm'} className={dialog.type.startsWith('delete-') ? 'tenant-danger-confirm' : ''} busy={busy} error={failure} close={() => setDialog(null)} submit={submit}>
      {dialog.type === 'status' && <><p>Current status: <TenantPill value={status} /></p><label>New status<select name="status" required defaultValue=""><option value="">Select status</option>{targets.map((value) => <option key={value}>{value}</option>)}</select></label></>}
      {dialog.type === 'choose-plan' && <><label>Plan<select name="plan" required defaultValue=""><option value="">Select a plan</option>{readCommercial().plans.filter(row=>['START','GROUP'].includes(row.code)&&row.status==='Active').map(row=><option key={row.id} value={row.id}>{row.name} · {money(row.price,row.currency)} {row.cycle}</option>)}</select></label><p className="tenant-muted">Test activation. Payment is not collected.</p></>}
      {dialog.type === 'branch' && <><label>Branch name<input name="name" defaultValue={dialog.row?.name} required maxLength={120} /></label><label>Address<input name="address" defaultValue={dialog.row?.address ?? dialog.row?.location} required maxLength={254} /></label><label>Trade licence<input name="licence" defaultValue={dialog.row?.licence ?? dialog.row?.tradeLicence} maxLength={120} /></label><p className="tenant-muted">A branch uses the parent tenant's Participant ID — no separate TIN or Peppol ID.</p></>}
      {dialog.type === 'document' && <><label>Document<input type="file" name="file" accept="application/pdf,image/png,image/jpeg" required /></label><p className="tenant-muted">Test stores document metadata. File storage and downloads require a connected backend.</p></>}
      {dialog.type === 'edit-document' && <><label>Document name<input name="name" defaultValue={dialog.row.name} required maxLength={254} /></label><label>Expiry date<input name="expiry" type="date" defaultValue={String(dialog.row.expiresAt ?? dialog.row.expires ?? dialog.row.expiry ?? '').slice(0, 10)} /></label></>}
      {['delete-branch', 'delete-document'].includes(dialog.type) && <p>Delete <strong>{dialog.row.name ?? dialog.row.type}</strong> from this tenant?</p>}
      {dialog.type === 'grant' && <p className="status-warning">Revoking the grant disconnects this tenant.</p>}
      {reasons.has(dialog.type) && <label>Reason<textarea name="reason" required rows={3} maxLength={500} /></label>}
    </UserDialog>}
  </div>
}
