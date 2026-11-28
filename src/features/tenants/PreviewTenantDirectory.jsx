import { useId, useState } from 'react'
import { Building2, ClipboardList, EllipsisVertical, Layers3, Plus, Search, ShieldCheck, ShieldOff } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/FoundationUI.jsx'
import DataTable from '../../components/DataTable.jsx'
import { TenantStatusConfirm, TenantStatusControl } from './TenantStatusControl.jsx'
import { TenantEditorDialog } from './TenantEditor.jsx'
import TenantInviteDialog from './TenantInviteDialog.jsx'
import { tenantBase, tenantStatuses, useLocalTenants } from './localTenantState.js'
import { companyName, companyType, onboardingLabel, pendingStatuses, previewTargets, tenantCountry, tenantTypes } from './tenantDirectoryModel.js'
import { emirates, formatTenantDate, plans, steps, tenantPageSizes } from './model.js'
import { tenantDisplayStatus } from './tenantFlowData.js'

function TenantRowMenu({ row, route, listUrl, open }) {
  const id = useId()
  function anchor(event) {
    const button = event.currentTarget.getBoundingClientRect()
    const menu = document.getElementById(id)
    menu.style.setProperty('--menu-top', button.bottom + 145 > innerHeight ? Math.max(4, button.top - 137) + 'px' : button.bottom + 4 + 'px')
    menu.style.setProperty('--menu-right', Math.max(4, innerWidth - button.right) + 'px')
  }

  return <>
    <button className="tenant-row-menu-button" type="button" popoverTarget={id} onClick={anchor} aria-label={'Actions for ' + companyName(row)}><EllipsisVertical size={16} /></button>
    <div className="tenant-row-menu phase-tenant-menu" id={id} popover="auto">
      <Link to={route} state={{ listUrl }}>View Details</Link>
      {!['Archived', 'Disconnected'].includes(tenantDisplayStatus(row)) && <button type="button" onClick={() => { document.getElementById(id).hidePopover(); open('edit', row) }}>Edit</button>}
      {previewTargets(row).length > 0 && <button type="button" onClick={() => { document.getElementById(id).hidePopover(); open('status', row) }}>Change Status</button>}
    </div>
  </>
}

export default function PreviewTenantDirectory() {
  const records = useLocalTenants()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const { state } = useLocation()
  const { search = '', type = '', status = '', country = '', from = '', to = '', sort = 'newest' } = Object.fromEntries(params)
  const limit = tenantPageSizes.includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 10
  const legacyFilters = [['emirate', 'Emirate', emirates], ['plan', 'Plan', plans], ['stage', 'Onboarding stage', [...steps, 'Pending Approval', 'Complete']]]
  const invalidDates = from && to && from > to
  const query = (search || params.get('q') || '').trim().toLowerCase()
  const matches = records.filter((row) => {
    const date = (row.joinedAt ?? '').slice(0, 10)
    return !invalidDates && (!type || companyType(row) === type) && (!status || tenantDisplayStatus(row) === status)
      && legacyFilters.every(([key]) => !params.get(key) || row[key] === params.get(key))
      && (!country || tenantCountry(row) === country) && (!from || date >= from) && (!to || (date && date <= to))
      && [row.id, companyName(row), row.email, row.trn, row.tin, row.participantId].some((value) => String(value ?? '').toLowerCase().includes(query))
  }).sort((a, b) => sort === 'name' ? companyName(a).localeCompare(companyName(b)) : sort === 'oldest' ? (a.joinedAt ?? '').localeCompare(b.joinedAt ?? '') : (b.joinedAt ?? '').localeCompare(a.joinedAt ?? ''))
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
    { id: 'id', label: 'Tenant ID' },
    { id: 'name', label: 'Company name', render: (row) => <Link to={route(row)} state={{ listUrl }}>{companyName(row)}</Link> },
    { id: 'type', label: 'Tenant type', render: companyType },
    { id: 'parent', label: 'Parent company', render: (row) => parentNames.get(row.parentId) ?? '—' },
    { id: 'trn', label: 'TRN', render: (row) => row.trn || '—' },
    { id: 'country', label: 'Country', render: tenantCountry },
    { id: 'status', label: 'Status', render: (row) => <TenantStatusControl row={row} targets={previewTargets(row)} select={value=>open('status',row,value)} /> },
    { id: 'onboarding', label: 'Onboarding', render: onboardingLabel },
    { id: 'joinedAt', label: 'Created', render: (row) => formatTenantDate(row.joinedAt) },
    { id: 'actions', label: 'Actions', render: (row) => <TenantRowMenu row={row} route={route(row)} listUrl={listUrl} open={open} /> },
  ]
  const select = (key, label, value, options) => <label key={key}>{label}<select value={value} onChange={(event) => update(key, event.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
  const options = (values) => [['', 'All'], ...values.map((value) => [value, value])]
  return <div className="tenants-view tenant-directory super-tenants">
    <PageHeader title="Tenant Management" actions={<div className="tenant-actions">
      <button className="tenant-secondary" type="button" onClick={() => open('invite')}>Send Invite</button>
      <button className="tenant-primary" type="button" onClick={() => open('add')}><Plus size={15} /> Add Tenant</button>
    </div>} />
    {(notice || state?.notice) && <p role="status" className="company-success">{notice || state.notice}</p>}
    <dl className="phase-tenant-kpis">{metrics.map(([label, count, Icon]) => <div className="panel" key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{count}</dd></div>)}</dl>
    <section className="panel tenant-list-panel">
      <div className="phase-tenant-toolbar">
        <div className="company-view-switch" role="group" aria-label="Tenant type tabs">{[['', 'All Tenants'], ['Parent Company', 'Parent Companies'], ['Subsidiary', 'Subsidiaries']].map(([id, label]) => <button key={id} type="button" aria-pressed={type === id} onClick={() => update('type', id)}>{label}</button>)}</div>
        <label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search by company name, tenant ID or TRN" placeholder="Search tenants" value={search || params.get('q') || ''} onChange={(event) => update('search', event.target.value)} /></label>
      </div>
      <div className="tenant-filters phase-tenant-filters">
        {select('type', 'Tenant type', type, options(tenantTypes))}
        {select('status', 'Status', status, options([...tenantStatuses, 'Disconnected']))}
        {select('country', 'Country', country, [['', 'All'], ['AE', 'United Arab Emirates']])}
        <label>Created from<input type="date" value={from} onChange={(event) => update('from', event.target.value)} /></label>
        <label>Created to<input type="date" value={to} onChange={(event) => update('to', event.target.value)} /></label>
        {legacyFilters.map(([key, label, values]) => select(key, label, params.get(key) ?? '', options(values)))}
        {select('sort', 'Sort by', sort, [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['name', 'Company name']])}
        <button type="button" className="tenant-secondary" onClick={() => setParams({})}>Clear filters</button>
      </div>
      {invalidDates && <p className="form-error" role="alert">Choose a created-from date on or before the created-to date.</p>}
      <DataTable className="tenant-table phase-tenant-table" label="Tenants" columns={columns} rows={matches.slice((page - 1) * limit, page * limit)} emptyMessage="No tenants match your filters." />
      <footer className="tenant-pagination"><div className="tenant-page-summary"><span>{matches.length} tenants · Page {page} of {pages}</span>
        <label>Rows <select aria-label="Rows per page" value={limit} onChange={(event) => update('limit', event.target.value)}>{tenantPageSizes.map((size) => <option key={size}>{size}</option>)}</select></label>
      </div>
        <div className="tenant-page-controls"><button type="button" disabled={page <= 1} onClick={() => update('page', page - 1)}>Previous</button><button type="button" disabled={page >= pages} onClick={() => update('page', page + 1)}>Next</button></div>
      </footer>
    </section>
    {dialog?.type === 'status' && <TenantStatusConfirm row={dialog.row} preview targets={previewTargets(dialog.row)} initialStatus={dialog.initialStatus} close={() => setDialog(null)} saved={saved} />}
    {['add', 'edit'].includes(dialog?.type) && <TenantEditorDialog tenantId={dialog.row?.id} close={() => setDialog(null)} saved={saved} />}
    {dialog?.type === 'invite' && <TenantInviteDialog close={() => setDialog(null)} saved={saved} />}

  </div>
}
