import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Eye, Mail, Search } from 'lucide-react'
import { TenantStatusConfirm, TenantStatusControl } from '../features/tenants/TenantStatusControl.jsx'
import { managedStatusTargets } from '../features/tenants/tenantDirectoryModel.js'
import PreviewTenantDirectory from '../features/tenants/PreviewTenantDirectory.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import '../styles/tenantDirectory.css'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { readManagedAccount } from '../features/users/api.js'
import TenantInviteDialog from '../features/tenants/TenantInviteDialog.jsx'
import { emirates, formatTenantDate, steps, tenantPageSizes } from '../features/tenants/model.js'
import { tenantBase, tenantStatuses, useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, resourceRows, sourceLabel, tenantAction, tenantDisplayStatus, tenantIdOf, tenantsApi, useTenantResource } from '../features/tenants/tenantFlowData.js'
import '../styles/tenants.css'
import '../styles/superAdminTenants.css'

export { TenantPill }

const fields = [
  ['name', 'Company Name'], ['trn', 'TRN'], ['tin', 'TIN'], ['participant', 'Participant ID'], ['emirate', 'Emirate'], ['status', 'Status'],
  ['source', 'Source'], ['grant', 'Grant Status'], ['plan', 'Plan'], ['invoices', 'Invoices This Month'], ['joined', 'Joined Date'],
]
const filters = [['status', 'Status', tenantStatuses], ['emirate', 'Emirate', emirates], ['plan', 'Plan', ['Starter', 'Group', 'Trial']], ['stage', 'Onboarding Stage', [...steps, 'Pending Approval', 'Complete']]]
const isUuid = (id) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)

export default function TenantsPage() {
  return isTenantPreview() ? <PreviewTenantDirectory /> : <ManagedTenantDirectory />
}

function ManagedTenantDirectory() {
  const [params, setParams] = useSearchParams()
  const [revision, refresh] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const local = useLocalTenants()
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const targetsFor = (row) => managedStatusTargets(tenantDisplayStatus(row), (permission) => account?.permissions?.includes(permission))
  const canInvite = preview || account?.permissions?.includes('tenants:onboard')
  const search = params.get('search') ?? params.get('q') ?? ''
  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1))
  const limit = tenantPageSizes.includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 10
  const query = new URLSearchParams({ search, ...Object.fromEntries(filters.map(([key]) => [key, params.get(key) ?? ''])), page: String(page), limit: String(limit) })
  if (query.get('status') === 'Onboarding') query.set('status', 'In Onboarding')
  const { data, error } = useTenantResource(preview ? null : tenantsApi + '?' + query, revision)
  const filtered = preview ? local.filter((row) =>
    filters.every(([key]) => !query.get(key) || row[key] === query.get(key)) &&
    [row.name, row.email, row.trn, row.tin, row.participantId ?? row.participant].some((value) => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))) : []
  const total = preview ? filtered.length : data?.total ?? resourceRows(data).length
  const pages = Math.max(1, data?.pages ?? Math.ceil(total / limit))
  const current = Math.min(data?.page ?? page, pages)
  const rows = (preview ? filtered.slice((current - 1) * limit, current * limit) : resourceRows(data)).map((row, index) => ({ ...row, tenantId: tenantIdOf(row), id: tenantIdOf(row) ?? index }))
  const listUrl = tenantBase + (params.size ? '?' + params : '')
  const loading = !preview && !data && !error

  function change(key, value) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (key === 'search') next.delete('q')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'search' })
  }

  function complete(message) {
    setDialog(null)
    setNotice(message)
    refresh((value) => value + 1)
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      await tenantAction(dialog.row.tenantId, dialog.type, { actor: account?.name, reason: String(new FormData(event.currentTarget).get('reason') ?? '').trim() })
      complete(dialog.type === 'revoke-invite' ? 'Invitation revoked.' : 'Invite sent')
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }

  const columns = fields.map(([id, label]) => ({
    id, label, render: (row) => {
      const values = { participant: row.participantId ?? row.participant, source: sourceLabel(row.source), plan: row.subscription?.status === 'Trial' ? 'Trial' : row.subscription?.plan?.name ?? row.subscription?.planName ?? row.plan, invoices: row.invoicesThisMonth ?? row.invoices }
      if (id === 'status') return <TenantStatusControl row={row} targets={targetsFor(row)} select={(initialStatus) => setDialog({ type: 'status', row, initialStatus })} />
      if (id === 'grant') return <TenantPill value={row.grant?.status ?? row.grantStatus} />
      if (id === 'joined') return formatTenantDate(row.joinedAt ?? row.joined)
      if (id !== 'name') return values[id] ?? row[id] ?? '—'
      const route = tenantBase + '/' + encodeURIComponent(row.tenantId)
      const pending = !['Archived', 'Disconnected'].includes(tenantDisplayStatus(row)) && (['Invited', 'Pending'].includes(row.status) || ['Invited', 'Pending'].includes(row.invitationStatus ?? row.inviteStatus))
      return <div className="super-tenant-row-name"><strong>{row.legalName ?? row.name}</strong>
        {(row.parentName ?? row.parentCompanyName) && <small>Subsidiary of {row.parentName ?? row.parentCompanyName}</small>}
        {isUuid(row.tenantId) && row.status === 'Invited' && <div className="tenant-actions">
          {canInvite && pending && <button type="button" className="tenant-link-button" onClick={() => { setFailure(''); setDialog({ type: 'resend', row }) }}>Resend Invite</button>}
          {canInvite && row.status === 'Invited' && <button type="button" className="tenant-link-button" onClick={() => { setFailure(''); setDialog({ type: 'revoke-invite', row }) }}>Revoke Invite</button>}
        </div>}
      </div>
    },
  }))
  columns.push({ id: 'actions', label: 'Actions', className: 'tenant-sticky-actions', render: (row) => isUuid(row.tenantId) &&
    <Link className="tenant-row-action" to={tenantBase + '/' + encodeURIComponent(row.tenantId)} state={{ listUrl }} title="View" aria-label="View"><Eye size={15} aria-hidden="true" /></Link> })

  return <div className="tenants-view tenant-directory super-tenants">
    <header className="page-heading"><div><h1>Tenant Management</h1></div>
      {canInvite && <button className="tenant-primary" type="button" onClick={() => setDialog({ type: 'invite' })}><Mail size={15} aria-hidden="true" /> Send Invite</button>}
    </header>
    {notice && <p className="company-success" role="status">{notice}</p>}
    <section className="panel tenant-list-panel">
      <div className="tenant-toolbar">
        <label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search by company name, email, TRN, TIN or Participant ID" placeholder="Search tenants" value={search} onChange={(event) => change('search', event.target.value)} /></label>
        <div className="tenant-filters">{filters.map(([key, label, values]) => <label key={key}>{label}<select value={query.get(key)} onChange={(event) => change(key, event.target.value)}><option value="">All</option>{values.map((value) => <option key={value}>{value}</option>)}</select></label>)}</div>
      </div>
      {error ? <div className="tenant-message"><p role="alert">Could not load tenants. Retry.</p><p className="tenant-muted">{error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div> :
        <div aria-busy={loading}><DataTable className="tenant-table" label="Tenants" columns={loading ? columns.map((column) => ({ ...column, render: () => <span className="tenant-skeleton" /> })) : columns} rows={loading ? [{ id: 1 }, { id: 2 }, { id: 3 }] : rows}
          emptyMessage={search || filters.some(([key]) => query.get(key)) ? 'No tenants match your filters.' : 'No tenants yet — tenants appear here after a business appoints this ASP in EmaraTax and approves the app.'} /></div>}
      <footer className="tenant-pagination"><span>{total} tenants · Page {current} of {pages}</span>
        <label>Rows <select aria-label="Rows per page" value={limit} onChange={(event) => change('limit', event.target.value)}>{tenantPageSizes.map((size) => <option key={size}>{size}</option>)}</select></label>
        <div className="tenant-page-controls"><button type="button" disabled={loading || Boolean(error) || current <= 1} onClick={() => change('page', current - 1)}>Previous</button><button type="button" disabled={loading || Boolean(error) || current >= pages} onClick={() => change('page', current + 1)}>Next</button></div>
      </footer>
    </section>
    {dialog?.type === 'status' && <TenantStatusConfirm row={dialog.row} targets={targetsFor(dialog.row)} initialStatus={dialog.initialStatus} actor={account?.name} close={() => setDialog(null)} saved={complete} />}
    {dialog?.type === 'invite' && <TenantInviteDialog close={() => setDialog(null)} saved={complete} />}
    {['resend', 'revoke-invite'].includes(dialog?.type) && <UserDialog title={dialog.type === 'resend' ? 'Resend Invite' : 'Revoke Invite'} label="Confirm" busy={busy} error={failure} close={() => setDialog(null)} submit={submit}>
      <p>{dialog.row.legalName ?? dialog.row.name}</p>
      {dialog.type === 'revoke-invite' && <label>Reason<input name="reason" required maxLength={500} /></label>}
    </UserDialog>}
  </div>
}
