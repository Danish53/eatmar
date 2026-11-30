import { useState } from 'react'
import { Building2, ClipboardList, Eye, Layers3, Pencil, Search, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/FoundationUI.jsx'
import DataTable from '../../components/DataTable.jsx'
import TenantPill from './TenantPill.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { TenantStatusConfirm, TenantStatusControl } from './TenantStatusControl.jsx'
import { TenantEditorDialog } from './TenantEditor.jsx'
import TenantInviteDialog from './TenantInviteDialog.jsx'
import { changeLocalTenant, tenantBase, tenantStatuses, useLocalTenants } from './localTenantState.js'
import { canEditTenant, companyName, companyType, pendingStatuses, previewTargets } from './tenantDirectoryModel.js'
import { readCommercial } from '../billing/commercialPreview.js'
import { tenantCommercial } from '../billing/commercialModel.js'
import { emirates, formatTenantDate, steps, tenantPageSizes } from './model.js'
import { sourceLabel, tenantDisplayStatus } from './tenantFlowData.js'

function TenantRowActions({ row, route, listUrl, open }) {
  return <div className="tenant-inline-actions">
    <Link className="tenant-row-action" to={route} title="View" aria-label="View" state={{ listUrl }}><Eye size={15} aria-hidden="true" /></Link>
    {canEditTenant(row, true) && <button className="tenant-row-action" type="button" title="Edit" aria-label="Edit" onClick={() => open('edit', row)}><Pencil size={15} aria-hidden="true" /></button>}
  </div>
}

function ProspectActions({ row, open }) {
  if (row.status !== 'Invited') return null
  return <div className="tenant-actions">
    <button className="tenant-link-button" type="button" onClick={() => open('resend', row)}>Resend Invite</button>
    <button className="tenant-link-button" type="button" onClick={() => open('revoke-invite', row)}>Revoke Invite</button>
    {!row.grant && !row.grantStatus && !row.legalEntityId && !row.invoiceRecords?.length && <button type="button" className="tenant-row-action" title="Delete invite" aria-label="Delete invite" onClick={() => open('delete-invite', row)}><Trash2 size={15} aria-hidden="true" /></button>}
  </div>
}

export default function PreviewTenantDirectory() {
  const data = readCommercial()
  const records = useLocalTenants().map((row) => {
    const { subscription, plan } = tenantCommercial(data, row.id)
    return { ...row, plan: plan?.name, trial: subscription?.status === 'Trial' }
  })
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const { state } = useLocation()
  const { search = '', type = '', status = '' } = Object.fromEntries(params)
  const limit = tenantPageSizes.includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 10
  const planNames = [...new Set(data.plans.map(plan => plan.name))]
  if (records.some(row => row.trial)) planNames.push('Trial')
  const legacyFilters = [['emirate', 'Emirate', emirates], ['plan', 'Plan', planNames], ['stage', 'Onboarding stage', [...steps, 'Pending Approval', 'Complete']]]
  const query = (search || params.get('q') || '').trim().toLowerCase()
  const matches = records.filter((row) => {
    return (!type || companyType(row) === type) && (!status || row.status === status)
      && legacyFilters.every(([key]) => !params.get(key) || (key === 'plan' && params.get(key) === 'Trial' ? row.trial : row[key] === params.get(key)))
      && [companyName(row), row.email, row.contactEmail, row.trn, row.tin, row.participantId ?? row.participant].some((value) => String(value ?? '').toLowerCase().includes(query))
  }).sort((a, b) => (b.joinedAt ?? '').localeCompare(a.joinedAt ?? ''))
  const pages = Math.max(1, Math.ceil(matches.length / limit))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page')) || 1)))
  const listUrl = tenantBase + (params.size ? '?' + params : '')
  const parentNames = new Map(records.map((row) => [row.id, companyName(row)]))
  const route = (row) => tenantBase + '/' + encodeURIComponent(row.id)

  function update(key, value) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (key === 'search') next.delete('q')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'search' })
  }

  function open(type, row, initialStatus) { setError(''); setDialog({ type, row, initialStatus }) }
  function submitInviteAction(event) {
    event.preventDefault()
    try {
      changeLocalTenant(dialog.row.id, dialog.type, { reason: String(new FormData(event.currentTarget).get('reason') ?? '').trim() })
      saved(({ resend: 'Invitation recorded in this browser.', 'revoke-invite': 'Invitation revoked.', 'delete-invite': 'Invitation removed.' })[dialog.type])
    } catch (failure) { setError(failure.message) }
  }
  function saved(message) { setDialog(null); setNotice(message) }
  const metrics = [
    ['Total tenants', records.length, Building2], ['Active', records.filter((row) => tenantDisplayStatus(row) === 'Active').length, ShieldCheck],
    ['Pending', records.filter((row) => pendingStatuses.includes(tenantDisplayStatus(row))).length, ClipboardList],
    ['Suspended', records.filter((row) => tenantDisplayStatus(row) === 'Suspended').length, ShieldOff],
    ['Parent companies', records.filter((row) => companyType(row) === 'Parent Company').length, Building2],
    ['Subsidiaries', records.filter((row) => companyType(row) === 'Subsidiary').length, Layers3],
  ]
  const columns = [
    { id: 'name', label: 'Company Name', render: (row) => <div className="super-tenant-row-name"><Link to={route(row)} state={{ listUrl }}>{companyName(row)}</Link>
      {parentNames.has(row.parentId) && <small>Subsidiary of {parentNames.get(row.parentId)}</small>}
      <ProspectActions row={row} open={open} /></div> },
    { id: 'trn', label: 'TRN', render: (row) => row.trn || '—' },
    { id: 'tin', label: 'TIN', render: (row) => row.tin || '—' },
    { id: 'participant', label: 'Participant ID', render: (row) => row.participantId ?? row.participant ?? '—' },
    { id: 'emirate', label: 'Emirate', render: (row) => row.emirate || '—' },
    { id: 'status', label: 'Status', render: (row) => <TenantStatusControl row={row} targets={previewTargets(row)} select={(next) => open('status', row, next)} /> },
    { id: 'source', label: 'Source', render: (row) => sourceLabel(row.source) || '—' },
    { id: 'grant', label: 'Grant Status', render: (row) => <TenantPill value={row.grant?.status ?? row.grantStatus} /> },
    { id: 'plan', label: 'Plan', render: (row) => row.plan || '—' },
    { id: 'invoices', label: 'Invoices This Month', render: (row) => row.invoicesThisMonth ?? row.invoices ?? '—' },
    { id: 'joinedAt', label: 'Joined Date', render: (row) => formatTenantDate(row.joinedAt ?? row.joined) },
    { id: 'actions', label: 'Actions', className: 'tenant-sticky-actions', render: (row) => <TenantRowActions row={row} route={route(row)} listUrl={listUrl} open={open} /> },
  ]
  const select = (key, label, value, options) => <label key={key}>{label}<select value={value} onChange={(event) => update(key, event.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
  const options = (values) => [['', 'All'], ...values.map((value) => [value, value])]
  return <div className="tenants-view tenant-directory super-tenants">
    <PageHeader title="Tenant Management" actions={<div className="tenant-actions">
      <button className="tenant-secondary" type="button" onClick={() => open('invite')}>Send Invite</button>
    </div>} />
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    <dl className="phase-tenant-kpis">{metrics.map(([label, count, Icon]) => <div className="panel" key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{count}</dd></div>)}</dl>
    <section className="panel tenant-list-panel">
      <div className="phase-tenant-toolbar">
        <div className="company-view-switch" role="group" aria-label="Tenant type tabs">{[['', 'All Tenants'], ['Parent Company', 'Parent Companies'], ['Subsidiary', 'Subsidiaries']].map(([id, label]) => <button key={id} type="button" aria-pressed={type === id} onClick={() => update('type', id)}>{label}</button>)}</div>
        <label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search by company name, email, TRN, TIN or Participant ID" placeholder="Search tenants" value={search || params.get('q') || ''} onChange={(event) => update('search', event.target.value)} /></label>
      </div>
      <div className="tenant-filters phase-tenant-filters">
        {select('status', 'Status', status, options(tenantStatuses))}
        {legacyFilters.map(([key, label, values]) => select(key, label, params.get(key) ?? '', options(values)))}
        <button type="button" className="tenant-secondary" onClick={() => setParams({})}>Clear filters</button>
      </div>
      <DataTable className="tenant-table phase-tenant-table" label="Tenants" columns={columns} rows={matches.slice((page - 1) * limit, page * limit)} emptyMessage={records.length ? "No tenants match your filters." : "No tenants yet — tenants appear here after a business appoints this ASP in EmaraTax and approves the app."} />
      <footer className="tenant-pagination"><div className="tenant-page-summary"><span>{matches.length} tenants · Page {page} of {pages}</span>
        <label>Rows <select aria-label="Rows per page" value={limit} onChange={(event) => update('limit', event.target.value)}>{tenantPageSizes.map((size) => <option key={size}>{size}</option>)}</select></label>
      </div>
        <div className="tenant-page-controls"><button type="button" disabled={page <= 1} onClick={() => update('page', page - 1)}>Previous</button><button type="button" disabled={page >= pages} onClick={() => update('page', page + 1)}>Next</button></div>
      </footer>
    </section>
    {['resend', 'revoke-invite', 'delete-invite'].includes(dialog?.type) && <UserDialog title={({ resend: 'Resend Invite', 'revoke-invite': 'Revoke Invite', 'delete-invite': 'Delete invite' })[dialog.type]} label="Confirm" close={() => setDialog(null)} submit={submitInviteAction} error={error}>
      <p>{companyName(dialog.row)}</p>
      {dialog.type !== 'resend' && <label>Reason<input name="reason" required maxLength={500} /></label>}
    </UserDialog>}
    {dialog?.type === 'status' && <TenantStatusConfirm row={dialog.row} targets={previewTargets(dialog.row)} initialStatus={dialog.initialStatus} preview close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'edit' && <TenantEditorDialog tenantId={dialog.row?.id} close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'invite' && <TenantInviteDialog close={() => setDialog(null)} saved={saved} />}

  </div>
}
