import { useState } from 'react'
import { Building2, ClipboardList, Eye, Pencil, Layers3, Search, ShieldCheck, ShieldOff } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/FoundationUI.jsx'
import DataTable from '../../components/DataTable.jsx'
import { canEditTenant } from './tenantDirectoryModel.js'
import { TenantInviteActionDialog, TenantRowMenu } from './TenantRowMenu.jsx'
import { invitationWindow, inviteStatusText, tenantDisplayId, useInviteClock } from './tenantInvitation.js'
import TenantPill from './TenantPill.jsx'
import { TenantStatusConfirm, TenantStatusControl } from './TenantStatusControl.jsx'
import { TenantEditorDialog } from './TenantEditor.jsx'
import TenantInviteDialog from './TenantInviteDialog.jsx'
import { activeGroups, groupFor, groupHref, usePreviewGroups } from './groupMembership.js'
import { tenantBase, tenantStatuses, useLocalTenants } from './localTenantState.js'
import { companyName, companyType, pendingStatuses, previewTargets } from './tenantDirectoryModel.js'
import { readCommercial } from '../billing/commercialPreview.js'
import { billingMonth } from '../billing/commercialFixtures.js'
import { tenantCommercial } from '../billing/commercialModel.js'
import { emirates, formatTenantDate, steps, tenantPageSizes } from './model.js'
import { sourceLabel, tenantDisplayStatus } from './tenantFlowData.js'

export default function PreviewTenantDirectory() {
  const data = readCommercial()
  const groups = activeGroups(usePreviewGroups())
  const now = useInviteClock()
  const records = useLocalTenants().map((row) => {
    const { subscription, plan } = tenantCommercial(data, row.id)
    const usage = data.usage.find(item => item.entityId === row.id && item.month === billingMonth)
    return { ...row, group: groupFor(groups, row.id), invoicesThisMonth: usage ? usage.ar + usage.ap : row.status === 'Invited' ? 0 : undefined, plan: plan?.name, trial: subscription?.status === 'Trial' }
  })
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const { state } = useLocation()
  const { search = '', type = '', status = '' } = Object.fromEntries(params)
  const limit = tenantPageSizes.includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 10
  const planNames = [...new Set(data.plans.map(plan => plan.name))]
  if (records.some(row => row.trial)) planNames.push('Trial')
  const sourceOptions = [['', 'All'], ...[...new Set(records.map(row => row.source).filter(Boolean))].map(source => [source, sourceLabel(source)])]
  const legacyFilters = [['emirate', 'Emirate', emirates], ['plan', 'Plan', planNames], ['stage', 'Onboarding stage', [...steps, 'Pending Approval', 'Complete']]]
  const query = (search || params.get('q') || '').trim().toLowerCase()
  const groupFilter = params.get('group')
  const matches = records.filter((row) => {
    if (groupFilter && (groupFilter === 'none' ? row.group : row.group?.id !== groupFilter)) return false
    return (!type || companyType(row) === type) && (!status || tenantDisplayStatus(row) === status) && (!params.get('source') || row.source === params.get('source'))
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

  function open(type, row, initialStatus) { setDialog({ type, row, initialStatus }) }
  function saved(message) { setDialog(null); setNotice(message) }
  const metrics = [
    ['Total tenants', records.length, Building2], ['Active', records.filter((row) => tenantDisplayStatus(row) === 'Active').length, ShieldCheck],
    ['Pending', records.filter((row) => pendingStatuses.includes(tenantDisplayStatus(row))).length, ClipboardList],
    ['Suspended', records.filter((row) => tenantDisplayStatus(row) === 'Suspended').length, ShieldOff],
    ['Parent companies', records.filter((row) => companyType(row) === 'Parent Company').length, Building2],
    ['Subsidiaries', records.filter((row) => companyType(row) === 'Subsidiary').length, Layers3],
  ]
  const columns = [
    { id: 'tenantNumber', label: 'Tenant ID', render: tenantDisplayId },
    { id: 'name', label: 'Company Name', render: (row) => <div className="tenant-directory-company"><div className="super-tenant-row-name"><Link to={route(row)} state={{ listUrl }}>{companyName(row)}</Link>
      {parentNames.has(row.parentId) && <small>Subsidiary of {parentNames.get(row.parentId)}</small>}
      </div></div> },
    { id: 'trn', label: 'TRN', render: (row) => row.trn || '—' },
    { id: 'tin', label: 'TIN', render: (row) => row.tin || '—' },
    { id: 'participant', label: 'Participant ID', render: (row) => (row.participantId ?? row.participant) || '—' },
    { id: 'emirate', label: 'Emirate', render: (row) => row.emirate || '—' },
    { id: 'status', label: 'Status', render: (row) => row.status === 'Invited' ? <div className="super-tenant-row-name"><TenantPill value="Invited" /><small className="tenant-muted">{inviteStatusText(invitationWindow(row, now))}</small></div> : <TenantStatusControl row={row} targets={previewTargets(row)} select={(next) => open('status', row, next)} /> },
    { id: 'group', label: 'Group', render: row => row.group ? <Link to={groupHref(row.group.id)}>{row.group.name}</Link> : <span className="tenant-muted">No</span> },
    { id: 'source', label: 'Source', render: (row) => ['EmaraTax','EmaraTax appointment','Invite','API'].includes(row.source) ? sourceLabel(row.source) : '—' },
    { id: 'grant', label: 'Grant Status', render: (row) => <TenantPill value={row.grant?.status ?? row.grantStatus ?? (row.status === 'Invited' ? undefined : 'Pending')} /> },
    { id: 'plan', label: 'Plan', render: (row) => row.plan || <span className="tenant-muted">No</span> },
    { id: 'invoices', label: 'Usage This Month', render: (row) => row.invoicesThisMonth ?? row.invoices ?? '—' },
    { id: 'joinedAt', label: 'Joined Date', render: (row) => formatTenantDate(row.joinedAt ?? row.joined) },
    { id: 'actions', label: 'Actions', render: row => <div className="tenant-invite-row-actions">
      <Link className="tenant-row-action" to={route(row)} state={{ listUrl }} aria-label={'View ' + companyName(row)}><Eye size={15} aria-hidden="true" /></Link>
      {canEditTenant(row, true) && <button type="button" className="tenant-row-action" aria-label={'Edit ' + companyName(row)} onClick={() => open('edit', row)}><Pencil size={15} aria-hidden="true" /></button>}
      <TenantRowMenu row={row} href={route(row)} state={{ listUrl }} targets={previewTargets(row)} onStatus={next => open('status', row, next)} onInvite={type => open(type, row)} mayInvite now={now} />
    </div> },
  ]
  const select = (key, label, value, options) => <label key={key}>{label}<select value={value} onChange={(event) => update(key, event.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
  const options = (values) => [['', 'All'], ...values.map((value) => [value, value])]
  function exportCsv() {
    const cell = value => {
      const text = String(value ?? '')
      return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
    }
    const values = matches.map(row => [tenantDisplayId(row), companyName(row), row.trn, row.tin, row.participantId ?? row.participant, row.emirate, tenantDisplayStatus(row),
      row.group?.name ?? 'No', sourceLabel(row.source), row.grant?.status ?? row.grantStatus, row.plan ?? 'No', row.invoicesThisMonth, row.joinedAt ?? row.joined])
    const csv = [columns.filter(column => column.id !== 'actions').map(column => column.label), ...values].map(row => row.map(cell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'tenants.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <div className="tenants-view tenant-directory super-tenants">
    <PageHeader title="Tenant Management" actions={<div className="tenant-actions">
      <button className="tenant-secondary" type="button" onClick={exportCsv}>Export CSV</button>
      <button className="tenant-primary" type="button" onClick={() => open('invite')}>Send Invite</button>
    </div>} />
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    <dl className="phase-tenant-kpis">{metrics.map(([label, count, Icon]) => <div className="panel" key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{count}</dd></div>)}</dl>
    <section className="panel tenant-list-panel">
      <div className="phase-tenant-toolbar">
        <div className="company-view-switch" role="group" aria-label="Tenant type tabs">{[['', 'All Tenants'], ['Parent Company', 'Parent Companies'], ['Subsidiary', 'Subsidiaries']].map(([id, label]) => <button key={id} type="button" aria-pressed={type === id} onClick={() => update('type', id)}>{label}</button>)}</div>
        <label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search by company name, email, TRN, TIN or Participant ID" placeholder="Search tenants" value={search || params.get('q') || ''} onChange={(event) => update('search', event.target.value)} /></label>
      </div>
      <div className="tenant-filters phase-tenant-filters">
        {select('status', 'Status', status, options([...tenantStatuses, 'Disconnected']))}
        {select('group', 'Group', groupFilter ?? '', [['', 'All Groups'], ...groups.map(group => [group.id, group.name]), ['none', 'No Group']])}
        {select('source', 'Source', params.get('source') ?? '', sourceOptions)}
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
    {['resend', 'revoke-invite', 'delete-invite'].includes(dialog?.type) && <TenantInviteActionDialog type={dialog.type} row={dialog.row} close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'status' && <TenantStatusConfirm row={dialog.row} targets={previewTargets(dialog.row)} initialStatus={dialog.initialStatus} preview close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'edit' && <TenantEditorDialog tenantId={dialog.row?.id} close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'invite' && <TenantInviteDialog close={() => setDialog(null)} saved={saved} />}

  </div>
}
