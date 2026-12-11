import { useState } from 'react'
import { Building2, ClipboardList, Eye, Pencil, Layers3, ShieldCheck, ShieldOff } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/FoundationUI.jsx'
import DataTable from '../../components/DataTable.jsx'
import { CopyValue } from './TenantDetailCards.jsx'
import { TenantRowMenu } from './TenantRowMenu.jsx'
import TenantPill from './TenantPill.jsx'
import { TenantStatusConfirm, TenantStatusControl } from './TenantStatusControl.jsx'
import { TenantEditorDialog } from './TenantEditor.jsx'
import { groupTrnOf, vatTrnOf } from './taxGroup.js'
import { TaxGroupCell, TaxIdentity } from './TaxGroupCells.jsx'
import { tenantBase, tenantStatuses, useLocalTenants } from './localTenantState.js'
import { canEditTenant, companyName, companyType, listStage, pendingStatuses, previewTargets } from './tenantDirectoryModel.js'
import { readCommercial } from '../billing/commercialPreview.js'
import { tenantCommercial } from '../billing/commercialModel.js'
import { formatTenantDate } from './model.js'
import { tenantDisplayId, tenantDisplayStatus } from './tenantFlowData.js'

const pageSize = 10
const count = new Intl.NumberFormat('en-AE')
const emirateOptions = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain']
const planOptions = ['No Plan', 'Starter', 'Group']
const stageOptions = ['EmaraTax appointment', 'Grant created', 'Pending Approval', 'Active']
const filterKeys = ['search', 'q', 'status', 'taxGroup', 'groupTrn', 'emirate', 'plan', 'stage']
const isGroupRow = row => groupTrnOf(row) && row.vatGroup.representativeId === row.id
const grantOf = row => {
  const status = row.grant?.status ?? row.grantStatus
  return ['Active', 'Revoked'].includes(status) ? status : ''
}

export default function PreviewTenantDirectory() {
  const data = readCommercial()
  const records = useLocalTenants().map((row) => {
    const { plan } = tenantCommercial(data, row.id)
    const usage = data.usage.filter(item => item.entityId === row.id)
    // All recorded invoices, sent and received.
    return { ...row, plan: plan?.name, totalInvoices: usage.length ? count.format(usage.reduce((sum, item) => sum + item.ar + item.ap, 0)) : '—' }
  })
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const { state } = useLocation()
  const search = params.get('search') ?? params.get('q') ?? ''
  const query = search.trim().toLowerCase()
  const value = key => params.get(key) ?? ''
  const groupTrn = value('groupTrn')
  const taxGroup = groupTrn ? 'in' : value('taxGroup')
  // A group appears once, as its Representative. The other members are listed in the Entities tab of that group.
  const listedUnder = row => groupTrnOf(row) && row.vatGroup.representativeId !== row.id
    && records.some(item => item.id === row.vatGroup.representativeId && groupTrnOf(item) === groupTrnOf(row))
  const searchable = row => [tenantDisplayId(row), companyName(row), vatTrnOf(row), row.tin, row.participantId ?? row.participant]
  const textMatch = row => !query || searchable(row).some(text => String(text ?? '').toLowerCase().includes(query))
    || (groupTrnOf(row) && records.some(item => listedUnder(item) && groupTrnOf(item) === groupTrnOf(row) && searchable(item).some(text => String(text ?? '').toLowerCase().includes(query))))
  const hiddenMembers = records.filter(listedUnder).length
  const matches = records.filter((row) => {
    if (listedUnder(row)) return false
    const group = groupTrnOf(row)
    if (taxGroup === 'in' ? !group || groupTrn && group !== groupTrn : taxGroup === 'out' && group) return false
    return (!value('status') || tenantDisplayStatus(row) === value('status'))
      && (!value('emirate') || row.emirate === value('emirate'))
      && (!value('plan') || (value('plan') === 'No Plan' ? !row.plan : row.plan === value('plan')))
      && (!value('stage') || listStage(row) === value('stage'))
      && textMatch(row)
  }).sort((a, b) => (b.joinedAt ?? '').localeCompare(a.joinedAt ?? ''))
  const groups = new Map()
  for (const row of records) {
    const trn = groupTrnOf(row)
    if (trn) groups.set(trn, { name: row.vatGroup.name, members: (groups.get(trn)?.members ?? 0) + 1 })
  }
  const filtering = filterKeys.some(key => params.get(key))
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page')) || 1)))
  const listUrl = tenantBase + (params.size ? '?' + params : '')
  const route = (row) => tenantBase + '/' + encodeURIComponent(row.id)

  function update(key, next) {
    const updated = new URLSearchParams(params)
    if (key !== 'page') updated.delete('page')
    if (key === 'search') updated.delete('q')
    if (key === 'taxGroup') updated.delete('groupTrn')
    if (next) updated.set(key, next)
    else updated.delete(key)
    setParams(updated, { replace: key === 'search' })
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
    { id: 'name', label: 'Tenant', render: row => <div className="tenant-cell"><strong><Link to={route(row)} state={{ listUrl }}>{companyName(row)}</Link></strong><small>{tenantDisplayId(row)}</small></div> },
    { id: 'trn', label: 'TRN / TIN', render: (row) => <TaxIdentity tenant={row} /> },
    { id: 'participant', label: 'Participant ID', render: row => isGroupRow(row) ? <span className="tenant-muted" title="A group has no Participant ID of its own. Each entity has its own.">Per entity</span> : <CopyValue value={row.participantId ?? row.participant} label={'Participant ID for ' + companyName(row)} /> },
    { id: 'emirate', label: 'Emirate', render: (row) => row.emirate || '—' },
    { id: 'taxGroup', label: 'Tax Group', render: row => <TaxGroupCell tenant={row} /> },
    { id: 'plan', label: 'Plan', render: (row) => row.plan || <span className="tenant-muted">No</span> },
    { id: 'invoices', label: 'Total Invoices', render: (row) => row.totalInvoices },
    { id: 'grant', label: 'Grant Status', render: (row) => grantOf(row) ? <TenantPill value={grantOf(row)} /> : <span className="tenant-muted">—</span> },
    { id: 'status', label: 'Status', render: (row) => <TenantStatusControl row={row} targets={previewTargets(row)} select={(next) => open('status', row, next)} /> },
    { id: 'joinedAt', label: 'Joined Date', render: (row) => formatTenantDate(row.joinedAt ?? row.joined) },
    { id: 'actions', label: 'Actions', render: row => <div className="tenant-invite-row-actions">
      <Link className="tenant-row-action" to={route(row)} state={{ listUrl }} aria-label={'View ' + companyName(row)}><Eye size={15} aria-hidden="true" /></Link>
      <button type="button" className="tenant-row-action" aria-label={'Edit ' + companyName(row)} disabled={!canEditTenant(row, true)} onClick={() => open('edit', row)}><Pencil size={15} aria-hidden="true" /></button>
      <TenantRowMenu row={row} href={route(row)} state={{ listUrl }} targets={previewTargets(row)} onStatus={next => open('status', row, next)} />
    </div> },
  ]
  const select = (key, label, current, all, options) => <label>{label}<select value={current} onChange={(event) => update(key, event.target.value)}>
    <option value="">{all}</option>{options.map(option => <option key={option}>{option}</option>)}</select></label>
  const clearButton = <button type="button" className="tenant-link-button tenant-clear-filters" onClick={() => setParams({})}>Clear all filters</button>
  function exportCsv() {
    const cell = value => {
      const text = String(value ?? '')
      return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
    }
    const values = matches.map(row => [tenantDisplayId(row), companyName(row), vatTrnOf(row), row.tin, row.participantId ?? row.participant, row.emirate,
      !groupTrnOf(row) ? 'Individual' : row.vatGroup.representativeId === row.id ? 'Group - Representative' : 'Group - Member', row.plan ?? 'No', row.totalInvoices, grantOf(row) || '—', tenantDisplayStatus(row), formatTenantDate(row.joinedAt ?? row.joined)])
    const heads = ['Tenant ID', 'Company Name', 'TRN', 'TIN', 'Participant ID', 'Emirate', 'Tax Group', 'Plan', 'Total Invoices', 'Grant Status', 'Status', 'Joined Date']
    const csv = [heads, ...values].map(row => row.map(cell).join(',')).join('\r\n')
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
    </div>} />
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    <dl className="phase-tenant-kpis">{metrics.map(([label, count, Icon]) => <div className="panel" key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{count}</dd></div>)}</dl>
    <section className="panel tenant-list-panel">
      <div className="tenant-filters phase-tenant-filters tenant-list-filters">
        <label className="tenant-list-search">Search<input type="search" placeholder="Search Tenant ID, Company, TRN, TIN, Participant ID" value={search} onChange={(event) => update('search', event.target.value)} /></label>
        {select('status', 'Status', value('status'), 'All Statuses', tenantStatuses)}
        <label>Tax Group<select value={taxGroup} onChange={event => update('taxGroup', event.target.value)}>
          <option value="">All Tenants</option><option value="out">Individual</option><option value="in">Group</option></select></label>
        {taxGroup === 'in' && <label>Group<select aria-label="Group" value={groupTrn} onChange={event => update('groupTrn', event.target.value)}>
          <option value="">All groups</option>{[...groups].map(([trn, group]) => <option key={trn} value={trn}>{(group.name || 'Tax Group') + ' · ' + group.members + ' entities'}</option>)}
        </select></label>}
        {select('emirate', 'Emirate', value('emirate'), 'All Emirates', emirateOptions)}
        {select('plan', 'Plan', value('plan'), 'All Plans', planOptions)}
        {select('stage', 'Onboarding Stage', value('stage'), 'All Stages', stageOptions)}
        {filtering && clearButton}
      </div>
      <p className="tenant-muted tenant-list-count" role="status">{matches.length + (matches.length === 1 ? ' tenant' : ' tenants')}{hiddenMembers > 0 && ' · ' + hiddenMembers + ' more group entities are listed inside their group’s Representative'}</p>
      {matches.length ? <>
        <p className="tenant-muted tenant-list-scroll-hint">Scroll sideways to see all columns →</p>
        <DataTable className="tenant-table phase-tenant-table tenant-list-table" label="Tenants" columns={columns} rows={matches.slice((page - 1) * pageSize, page * pageSize)} />
        <footer className="tenant-pagination">
          <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, matches.length)} of {matches.length} {matches.length === 1 ? 'tenant' : 'tenants'}</span>
          <div className="tenant-page-controls"><button type="button" disabled={page <= 1} onClick={() => update('page', page - 1)}>Previous</button>
            {Array.from({ length: pages }, (_, index) => index + 1).map(number => <button type="button" key={number} aria-current={number === page ? 'page' : undefined} onClick={() => update('page', number)}>{number}</button>)}
            <button type="button" disabled={page >= pages} onClick={() => update('page', page + 1)}>Next</button></div>
        </footer>
      </> : <div className="tenant-list-empty">{records.length ? <><p>No tenants match these filters.</p>{filtering && clearButton}</>
        : <><p>No tenants yet.</p><p className="tenant-muted">Tenants appear here once a business appoints the ASP in EmaraTax.</p></>}</div>}
    </section>
    {dialog?.type === 'status' && <TenantStatusConfirm row={dialog.row} targets={previewTargets(dialog.row)} initialStatus={dialog.initialStatus} preview close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'edit' && <TenantEditorDialog tenantId={dialog.row?.id} close={() => setDialog(null)} saved={saved} />}

  </div>
}
