import { useState } from 'react'
import { ArrowLeft, Download, Eye } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, resourceRows, tenantApi, tenantIdOf, tenantsApi, useTenantResource, tenantDisplayId } from '../features/tenants/tenantFlowData.js'
import { readManagedAccount } from '../features/users/api.js'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import InvoiceEvidencePage from '../features/invoices/InvoiceEvidencePage.jsx'
import { canInspect, datePart, ftaIncomplete, invoiceBase, invoiceDetailsPath, invoiceId, invoiceOutcome, isDraft, normalizeInvoice, normalized } from '../features/invoices/invoiceMonitoring.js'
import { downloadEvidence, encodeCsv, invoiceDate, invoiceMoney, invoiceStatus, statusOptions, tenantInvoicePath, transportStatus } from '../features/invoices/invoicePresentation.js'
import { previewInvoiceRows, retryFtaReporting, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { tddStatuses } from '../features/invoices/ftaModel.js'
import TenantPill from '../features/tenants/TenantPill.jsx'
import '../styles/tenantDirectory.css'
import '../styles/invoiceManagement.css'

const dateRanges = [['1', 'Today'], ['7', 'Last 7 Days'], ['30', 'Last 30 Days'], ['90', 'Last 90 Days']]
const dateInDubai = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Dubai' })
const pageSize = 20
const keyOf = row => row.tenantId + ':' + invoiceId(row)
const validationOptions = ['Passed', 'Failed', 'Warnings']
const legacyStatus = { Delivered: 'Peppol Delivered', Failed: 'Peppol Rejected' }
const kpis = [
  ['total', 'Total invoices', () => true],
  ['delivered', 'Delivered (Peppol)', row => row.exchange === 'Delivered'],
  ['confirmed', 'FTA confirmed', row => row.reporting === 'Confirmed'],
  ['draft', 'Draft', isDraft],
  ['pending', 'Pending delivery', row => row.exchange === 'Pending' && !isDraft(row)],
  ['failed', 'Failed / rejected', row => invoiceOutcome(row) === 'Failed / rejected'],
  ['unconfirmed', 'FTA not confirmed', ftaIncomplete],
]

export default function InvoiceManagementPage() {
  const [params, setParams] = useSearchParams()
  const direction = params.get('direction') === 'AP' ? 'AP' : 'AR'
  const { invoiceRecordId } = useParams()
  const { state } = useLocation()
  const [revision, refresh] = useState(0)
  const retries = useReportingRetries()
  const local = useLocalTenants()
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const canOpen = value => canInspect(account, preview, value === 'AR' ? 'invoices:view-sent' : 'invoices:view-received')
  const allowed = canOpen(direction)
  const canExport = canInspect(account, preview, 'invoices:export')
  const canViewTenant = canInspect(account, preview, 'tenants:view')
  const tenantId = params.get('tenant') ?? account?.tenantId ?? ''
  const directory = useTenantResource(!invoiceRecordId && !preview && allowed && canViewTenant ? tenantsApi + '?page=1&limit=50' : null, revision)
  const history = useTenantResource(!preview && allowed && tenantId ? tenantApi(tenantId) + '/invoices?direction=' + direction : null, revision)
  const tenants = preview ? local : resourceRows(directory.data)
  const owner = tenants.find(row => tenantIdOf(row) === tenantId)
  const rows = preview ? previewInvoiceRows(local, direction, tenantId, retries) : resourceRows(history.data)
    .filter(row => (!row.direction || row.direction === direction) && (!row.tenantId || row.tenantId === tenantId) && !row.sample && !row.demo)
    .map(row => normalizeInvoice(row, direction, owner ?? { id: tenantId })).filter(invoiceId)
  const error = history.error ?? directory.error
  const loading = !preview && Boolean(allowed && tenantId && !history.data && !history.error)
  const retry = async (row, reason) => {
    const message = await retryFtaReporting(row, reason, preview)
    refresh(value => value + 1)
    return message
  }
  const fallbackBack = invoiceBase + '?' + new URLSearchParams({ direction, ...(tenantId ? { tenant: tenantId } : {}) })
  const origin = typeof state?.listUrl === 'string' ? state.listUrl : ''
  const back = origin === '/dashboard' || [invoiceBase, '/operations/fta-reporting', tenantInvoicePath(tenantId)]
    .some(path => origin.startsWith(path + '?')) ? origin : fallbackBack
  if (invoiceRecordId) {
    const row = rows.find(item => String(invoiceId(item)) === invoiceRecordId && (item.tenantId ?? '') === tenantId)
    if (allowed && !loading && !error && row) return <InvoiceEvidencePage key={keyOf(row)} {...{row, back, params, account, retry, preview}} tenant={owner} />
    return <div className="tenants-view tenant-record"><Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to invoices</Link>
      <PageState type={loading ? 'loading' : 'error'} message={loading ? 'Loading invoice…' : !allowed || [401, 403].includes(error?.status) ? 'Invoice access is restricted.' : error ? 'Invoice data is unavailable.' : 'Invoice not found in the selected tenant and direction.'}
        retry={error && ![401, 403].includes(error.status) ? () => refresh(value => value + 1) : undefined} />
    </div>
  }

  const filters = Object.fromEntries(params)
  const legacyExchange = legacyStatus[filters.status] && filters.status
  const status = legacyExchange ? '' : filters.status ?? ''
  const fta = filters.fta ?? filters.reporting ?? ''
  const todayKey = dateInDubai.format(Date.now())
  const range = dateRanges.some(([key]) => key === filters.range) ? Number(filters.range) : 0
  const start = range ? new Date(Date.parse(todayKey + 'T00:00:00Z') - (range - 1) * 86400000).toISOString().slice(0, 10) : filters.from
  const end = range ? todayKey : filters.to
  const term = normalized(filters.search)
  const matchingScope = rows.filter(row => {
    const issued = datePart(row.issued)
    return (!start || issued >= start) && (!end || issued && issued <= end)
      && (!term || [row.number, row.uuid, invoiceId(row), row.tenant, row.buyer?.name].some(value => normalized(value).includes(term)))
      && (!filters.validation || normalized(row.validation) === normalized(filters.validation))
  })
  const card = kpis.find(([id]) => id === filters.summary)
  const matches = matchingScope.filter(row => (!status || invoiceStatus(row) === status) && (!fta || row.reporting === fta)
    && (!card || card[2](row)) && (!(filters.exchange || legacyExchange) || row.exchange === (filters.exchange || legacyExchange)))
    .sort((a, b) => String(b.issued ?? '').localeCompare(String(a.issued ?? '')))
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(filters.page)) || 1))
  const sent = direction === 'AR'
  const title = sent ? 'AR Invoices' : 'AP Invoices'
  const listUrl = invoiceBase + '?' + new URLSearchParams({ ...filters, direction })
  const clear = () => setParams({ direction })
  const change = (key, value) => {
    const next = new URLSearchParams(params)
    next.set('direction', direction)
    if (key !== 'page') next.delete('page')
    if (key === 'status' || key === 'fta') { next.delete('summary'); next.delete('exchange') }
    if (key === 'fta') next.delete('reporting')
    if (key === 'range') { next.delete('from'); next.delete('to') }
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'search' })
  }
  const chooseCard = id => {
    const next = new URLSearchParams(params)
    for (const key of ['summary', 'status', 'fta', 'reporting', 'exchange', 'page']) next.delete(key)
    next.set('direction', direction)
    if (id === 'delivered') next.set('exchange', 'Delivered')
    if (id === 'confirmed') next.set('fta', 'Confirmed')
    if (!['total', 'delivered', 'confirmed'].includes(id)) next.set('summary', id)
    setParams(next)
  }
  const changeDirection = value => {
    const next = new URLSearchParams(params)
    next.set('direction', value)
    next.delete('page')
    setParams(next)
  }
  const detailProps = row => ({ to: invoiceDetailsPath(row), state: { listUrl } })
  const column = (id, label, render, className) => ({ id, label, render, className })
  const columns = [
    column('number', 'Invoice ID', row => <Link {...detailProps(row)}>{row.number ?? invoiceId(row)}</Link>),
    column('uuid', 'UUID', row => row.uuid ? <span className="invoice-uuid" title={row.uuid}>{row.uuid.slice(0, 8)}…{row.uuid.slice(-4)}</span> : '—'),
    column('tenant', 'Tenant', row => {
      const tenant = tenants.find(item => tenantIdOf(item) === row.tenantId)
      return <div className="invoice-owner">{canViewTenant && row.tenantId ? <Link to={tenantInvoicePath(row.tenantId)}>{row.tenant ?? '—'}</Link> : row.tenant ?? '—'}
        <small>{row.tenantNumber ?? (tenant ? tenantDisplayId(tenant) : row.tenantId)}</small></div>
    }),
    column('issued', 'Date', row => invoiceDate(row.issued)),
    column('gross', 'Total', row => invoiceMoney(row.gross, row.currency), 'invoice-number-cell'),
    column('tax', 'Tax', row => invoiceMoney(row.tax, row.currency), 'invoice-number-cell'),
    column('status', 'Status', row => <TenantPill value={invoiceStatus(row)} />),
    column('reporting', 'FTA Status', row => <TenantPill value={row.reporting} />),
    column('exchange', 'Peppol Status', row => <TenantPill value={transportStatus(row)} />),
    column('actions', 'Actions', row => <Link {...detailProps(row)} className="tenant-row-action invoice-view-action" aria-label={'View ' + (row.number ?? invoiceId(row))}><Eye size={16} aria-hidden="true" /></Link>, 'invoice-number-cell'),
  ]
  const select = (key, label, options, value, all = 'All') => <label>{label}<select value={value ?? ''} onChange={event => change(key, event.target.value)}>
    <option value="">{all}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
  const options = values => values.map(value => [value, value])
  const exportCsv = () => downloadEvidence(direction + '-invoices.csv', 'text/csv;charset=utf-8', encodeCsv([
    columns.slice(0, -1).map(item => item.label),
    ...matches.map(row => [row.number ?? invoiceId(row), row.uuid, row.tenant, invoiceDate(row.issued), invoiceMoney(row.gross, row.currency), invoiceMoney(row.tax, row.currency), invoiceStatus(row), row.reporting, transportStatus(row)]),
  ]))

  return <div className="tenants-view tenant-directory super-tenants invoice-monitoring invoice-redesign">
    <PageHeader title={title} description={sent ? 'Invoices sent by tenants (AR).' : 'Invoices received by tenants (AP).'} actions={allowed && canExport &&
      <button type="button" className="tenant-secondary" disabled={loading || Boolean(error) || !matches.length} onClick={exportCsv}><Download size={15} aria-hidden="true" /> Export CSV</button>} />
    <div className="company-view-switch invoice-direction" role="group" aria-label="Invoice direction">{['AR', 'AP'].filter(canOpen).map(value =>
      <button key={value} type="button" aria-pressed={value === direction} onClick={() => changeDirection(value)}>{value === 'AR' ? 'AR Invoices (Sent)' : 'AP Invoices (Received)'}</button>)}</div>
    {allowed && !loading && !error && (preview || tenantId) && <div className="invoice-kpis" aria-label="Invoice summary">
      {kpis.map(([id, label, test]) => <button type="button" className="panel" key={id} onClick={() => chooseCard(id)}
        aria-pressed={id === 'delivered' ? filters.exchange === 'Delivered' : id === 'confirmed' ? fta === 'Confirmed' : id !== 'total' ? filters.summary === id : !filters.exchange && !filters.summary && !fta && !status}>
        <span>{label}</span><strong>{matchingScope.filter(test).length.toLocaleString('en-AE')}</strong>
      </button>)}
    </div>}
    <section className="panel tenant-list-panel">
      {!allowed ? <PageState type="error" message="You do not have access to these invoices." /> : <>
        <div className="tenant-filters phase-tenant-filters invoice-visible-filters">
          <AccessSearch label="Search invoice, tenant or buyer" value={filters.search ?? ''} change={value => change('search', value)} />
          {select('tenant', 'Tenant', [...(tenantId && !owner ? [[tenantId, tenantId]] : []), ...tenants.map(row => [tenantIdOf(row), row.name])], tenantId, preview ? 'All tenants' : 'Select tenant')}
          {select('status', 'Status', options(statusOptions), status || legacyStatus[legacyExchange] || (filters.exchange === 'Delivered' ? 'Peppol Delivered' : ''), 'All statuses')}
          {select('fta', 'FTA', options(tddStatuses), fta)}
          {select('validation', 'Validation', options(validationOptions), filters.validation)}
          {select('range', 'Date range', dateRanges, filters.range, 'All dates')}
          <button type="button" className="tenant-link-button invoice-clear" onClick={clear}>Clear all</button>
        </div>
        {!loading && !error && <p className="invoice-result-count" role="status">{matches.length} {matches.length === 1 ? 'invoice' : 'invoices'}</p>}
        {loading ? <PageState type="loading" message="Loading invoices…" /> : error ? <PageState type="error" message={[401, 403].includes(error.status) ? 'Invoice access is restricted.' : 'Invoice data is unavailable.'} retry={() => refresh(value => value + 1)} /> :
          <DataTable label={title} className="tenant-table invoice-redesign-table" columns={columns} rows={matches.slice((page - 1) * pageSize, page * pageSize)} rowKey={keyOf}
            emptyMessage={<div className="invoice-empty">{!preview && !tenantId ? 'Select a tenant to view invoice history.' : rows.length ? <><strong>No invoices match these filters.</strong><button type="button" className="tenant-secondary" onClick={clear}>Clear all filters</button></> : <><strong>No invoices yet.</strong><span>Invoices appear here once a tenant sends or receives one.</span></>}</div>} />}
        {!loading && !error && <footer className="tenant-pagination">
          <span>{matches.length ? 'Showing ' + ((page - 1) * pageSize + 1) + '–' + Math.min(page * pageSize, matches.length) + ' of ' + matches.length + ' invoices' : 'Showing 0 invoices'}</span>
          <div><button type="button" disabled={page <= 1} onClick={() => change('page', page - 1)}>Previous</button>
            <span aria-current="page">Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => change('page', page + 1)}>Next</button></div>
        </footer>}
      </>}
    </section>
  </div>
}
