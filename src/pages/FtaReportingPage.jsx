import { useState } from 'react'
import { Download, Eye } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import { readManagedAccount, userRequest } from '../features/users/api.js'
import { auditDay, auditTime } from '../features/users/auditModel.js'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { useUserData } from '../features/users/useUserData.js'
import FtaReportingDetails, { FtaFacts } from '../features/invoices/FtaReportingDetails.jsx'
import { directionLabel, ftaAmount, ftaRetryAllowed, tddEvidence, tddHelp, tddStatuses } from '../features/invoices/ftaModel.js'
import { canInspect, datePart, ftaIncomplete, invoiceDetailsPath, invoiceId, normalizeInvoice } from '../features/invoices/invoiceMonitoring.js'
import { previewInvoiceRows, retryFtaReporting, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import '../styles/tenantDirectory.css'

const denied = 'You do not have permission to view FTA Reporting.'
const dash = '—'
const day = 86_400_000
const keyOf = row => JSON.stringify([row.tenantId ?? null, row.id])
const columns = [
  ['Invoice', row => row.number ?? dash], ['Date', row => datePart(row.issued) || dash], ['Tenant', row => row.tenant ?? dash],
  ['Buyer', row => row.buyer?.name ?? dash], ['Direction', row => directionLabel(row.direction)], ['Amount (AED)', ftaAmount],
  ['Peppol status', row => row.exchange], ['FTA / TDD status', row => row.reporting],
  ['Last attempted', row => auditTime(tddEvidence(row).attempted)], ['Error', row => tddEvidence(row).error ?? dash], ['Actions', () => ''],
]
const statusOptions = [...tddStatuses.slice(1), tddStatuses[0]]
const csvCell = value => {
  const text = String(value ?? '')
  return '"' + (/^\s*[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"'
}
function previewCsv(rows) {
  return [columns.map(([label]) => label), ...rows.map(row => columns.map(([, value]) => value(row)))].map(row => row.map(csvCell).join(',')).join('\r\n')
}

function reportingHistory(row) {
  const rows = (row.reportingHistory ?? row.events ?? []).filter(event => row.reportingHistory || event.name?.startsWith('FTA'))
    .map((event, index) => ({ ...event, id: event.id ?? 'reporting-' + index }))
  const evidence = tddEvidence(row)
  if (row.reporting === 'Confirmed' && evidence.confirmedAt && !rows.some(event => event.result === 'Confirmed')) {
    rows.push({ id: 'confirmed', at: evidence.confirmedAt, name: 'FTA confirmation', result: 'Confirmed' })
  }
  return rows
}

function ReportingDrawer({ row, preview, mayRetry, refresh, close }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canRetry = !notice && mayRetry && ftaRetryAllowed(row, preview)
  async function retry() {
    if (busy || !canRetry) return
    setBusy(true)
    setError('')
    try { setNotice(await retryFtaReporting(row, undefined, preview)); refresh() }
    catch { setError('Could not request a reporting retry. The current status is unchanged.') }
    finally { setBusy(false) }
  }
  return <UserDialog title={(row.number ?? row.id) + ' — ' + directionLabel(row.direction)} label="Close" hideCancel busy={busy} className="tenant-editor-dialog fta-drawer"
    close={close} submit={event => { event.preventDefault(); close() }} error={error}>
    <FtaFacts items={[[ 'Tenant', row.tenant ], ['Buyer', row.buyer?.name], ['Date', datePart(row.issued)], ['Amount (AED)', ftaAmount(row)]]} />
    <FtaReportingDetails row={row} />
    <h3>Reporting History</h3>
    <DataTable className="tenant-table" label="Reporting History" emptyMessage="No records yet" rows={reportingHistory(row)}
      columns={[{ id: 'at', label: 'Time', render: event => auditTime(event.at) }, { id: 'name', label: 'Event' }, { id: 'result', label: 'Result' }]} />
    {canRetry && <button type="button" className="tenant-primary" disabled={busy} onClick={retry}>{busy ? 'Requesting retry…' : 'Retry reporting'}</button>}
    {notice && <p className="company-success" role="status">{notice}</p>}
  </UserDialog>
}

export default function FtaReportingPage() {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [selection, setSelection] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const allowed = canInspect(account, preview, 'fta:view')
  const mayRetry = canInspect(account, preview, 'fta:retry')
  const tenants = useLocalTenants()
  const retries = useReportingRetries()
  const { data, error } = useUserData(!preview && allowed ? 'fta-reporting' : null, revision, 'fta-reporting')
  const rows = preview ? previewInvoiceRows(tenants, null, null, retries) : (data?.rows ?? [])
    .filter(row => ['AR', 'AP'].includes(row.direction) && !row.sample && !row.demo)
    .map(row => normalizeInvoice(row, row.direction)).filter(invoiceId)

  const get = key => params.get(key) ?? ''
  const today = auditDay(Date.now())
  const range = get('range')
  const custom = range === 'custom'
  const from = custom ? get('from') : ['1', '7', '30'].includes(range) ? auditDay(Date.parse(today + 'T00:00:00+04:00') - (Number(range) - 1) * day) : ''
  const to = custom ? get('to') : from ? today : ''
  const invalidDates = custom && (!from || !to || from > to)
  const search = get('q').trim().toLowerCase()
  const matches = rows.filter(row => {
    const issued = datePart(row.issued)
    return !invalidDates && (!get('tenant') || row.tenantId === get('tenant')) && (!get('direction') || row.direction === get('direction')) &&
      (!get('exchange') || row.exchange === get('exchange')) && (!get('reporting') || row.reporting === get('reporting')) &&
      (!from || Boolean(issued) && issued >= from && issued <= to) &&
      (!search || [row.number, row.buyer?.name, row.tenant].some(value => String(value ?? '').toLowerCase().includes(search)))
  }).sort((a, b) => datePart(b.issued).localeCompare(datePart(a.issued)))
  const metrics = [
    ['Reported & Confirmed', matches.filter(row => row.reporting === 'Confirmed').length],
    ['Reporting (in progress)', matches.filter(row => row.reporting === 'Reporting').length],
    ['Failed', matches.filter(row => row.reporting === 'Rejected').length],
    ['Not reported', matches.filter(row => row.reporting === 'Not reported').length],
  ]
  const pages = Math.max(1, Math.ceil(matches.length / 10))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(get('page'))) || 1))
  const selected = selection ? rows.find(row => keyOf(row) === selection) : null
  const tenantOptions = [...new Map(rows.filter(row => row.tenantId).map(row => [row.tenantId, row.tenant ?? row.tenantId])).entries()]

  function change(key, value) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'q' })
  }
  const select = (label, key, options, empty) => <label>{label}<select value={get(key)} onChange={event => change(key, event.target.value)}>
    <option value="">{empty}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>
  async function download() {
    if (invalidDates || exporting || !matches.length) return
    setExporting(true)
    setExportError('')
    try {
      const { csv } = preview ? { csv: previewCsv(matches) } : await userRequest('fta-reporting/export', { data: {
        filters: Object.fromEntries(['tenant', 'direction', 'exchange', 'reporting', 'range', 'from', 'to', 'q'].map(key => [key, get(key)])),
      } })
      if (typeof csv !== 'string') throw new Error('CSV unavailable')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'fta-reporting.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { setExportError('Could not download the filtered CSV.') }
    finally { setExporting(false) }
  }

  const bodyColumns = columns.map(([label, value], index) => ({
    id: label, label, render: row => index === 0 ? <Link to={invoiceDetailsPath(row, 'fta')} state={{ listUrl: '/operations/fta-reporting?' + params }}>{value(row)}</Link>
      : [4, 6, 7].includes(index) ? <><TenantPill value={value(row)} />
        {index === 7 && row.reporting === 'Not reported' && <small>{tddHelp['Not reported']}</small>}
        {index === 7 && row.reporting === 'Rejected' && <small>Reporting result: Failed</small>}
        {index === 7 && ftaIncomplete(row) && <small>Invoice incomplete — awaiting FTA confirmation</small>}</>
      : index === 10 ? <button type="button" className="tenant-row-action" title="View reporting details" aria-label={'View reporting for ' + (row.number ?? row.id)}
        onClick={() => setSelection(keyOf(row))}><Eye size={15} aria-hidden="true" /></button> : value(row),
  }))
  return <div className="tenants-view tenant-directory super-tenants">
    <PageHeader title="FTA Reporting" description="Monitor tax-data submissions and reporting outcomes." />
    {!allowed ? <PageState type="error" message={denied} /> : <>
      <dl className="phase-tenant-kpis four-column-kpis fta-kpis">{metrics.map(([label, value]) => <div key={label} className="panel"><dt>{label}</dt><dd>{preview || data ? value : dash}</dd></div>)}</dl>
      <section className="panel tenant-list-panel">
        <div className="tenant-filters phase-tenant-filters">
          <AccessSearch label="Search invoice number, buyer, or tenant…" value={get('q')} change={value => change('q', value)} />
          {select('Tenant', 'tenant', tenantOptions, 'All tenants')}
          {select('Direction', 'direction', [['AR','AR — Sent'], ['AP','AP — Received']], 'All')}
          {select('Peppol status', 'exchange', ['Delivered','Failed','Pending'].map(value => [value,value]), 'All')}
          {select('FTA / TDD status', 'reporting', statusOptions.map(value => [value,value]), 'All')}
          {select('Date range', 'range', [['1','Today'], ['7','Last 7 days'], ['30','Last 30 days'], ['custom','Custom range']], 'All dates')}
          {custom && ['from', 'to'].map(value => <label key={value}>{value === 'from' ? 'From' : 'To'}<input type="date" value={get(value)} onChange={event => change(value, event.target.value)} /></label>)}
          <button type="button" className="tenant-secondary" onClick={download} disabled={!matches.length || exporting || Boolean(error)}><Download size={15} aria-hidden="true" /> Download CSV</button>
        </div>
        {invalidDates && <p className="form-error" role="alert">Choose a valid start and end date.</p>}
        {(error || exportError) && <p className="form-error" role="alert">{exportError || (error.startsWith('Forbidden') ? denied : 'Reporting data could not be loaded.')}</p>}
        <DataTable className="tenant-table fta-reporting-table" label="FTA Reporting" columns={bodyColumns} rows={matches.slice((page - 1) * 10, page * 10)} rowKey={keyOf}
          emptyMessage={error ? 'Reporting data could not be loaded.' : !preview && !data ? 'Loading reports…' : 'No records match this view.'} />
        <footer className="tenant-pagination"><span>{matches.length} records · Page {page} of {pages}</span><div>
          <button type="button" disabled={page <= 1} onClick={() => change('page', page - 1)}>Previous</button>
          <button type="button" disabled={page >= pages} onClick={() => change('page', page + 1)}>Next</button>
        </div></footer>
      </section>
      {selected && <ReportingDrawer key={selection} row={selected} preview={preview} mayRetry={mayRetry}
        refresh={() => setRevision(value => value + 1)} close={() => setSelection(null)} />}
    </>}
  </div>
}
