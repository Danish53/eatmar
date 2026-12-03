import { useState } from 'react'
import { Download } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { demoAuditDirectory, demoAuditRows, recordDemoAuditExport } from '../features/users/demoAudit.js'
import AuditTable from '../features/users/AuditTable.jsx'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import { auditCategories, auditCsv, auditDenied } from '../features/users/auditModel.js'
import { readManagedAccount, userRequest } from '../features/users/api.js'
import { useUserData } from '../features/users/useUserData.js'
import '../styles/tenantDirectory.css'

const keys = ['category', 'action', 'tenant', 'range', 'from', 'to', 'result', 'q']
const previewMetrics = ['Total events', 'Failed events', 'Tenant changes', 'Role & user changes']
const managedMetrics = ['Total events today', 'Failed events today', 'Tenant changes this week', 'Role & user changes this week']

export default function AuditLogsPage() {
  const [query, setQuery] = useSearchParams()
  const [revision, refresh] = useState(0)
  const [failure, setFailure] = useState('')
  const [exporting, setExporting] = useState(false)
  const account = readManagedAccount()
  const denied = account && !account.permissions?.includes('audit:view')
  const get = key => query.get(key) ?? ''
  const custom = get('range') === 'custom'
  const invalid = custom && (!get('from') || !get('to') || get('from') > get('to'))
  const preview = isTenantPreview()
  const tenants = useLocalTenants()
  const retries = useReportingRetries()
  const remote = useUserData(denied || invalid || preview ? null : 'audit-logs?' + query, revision, 'audit-logs')
  const { error, loading } = remote
  const data = preview && !invalid ? demoAuditDirectory(demoAuditRows(tenants,previewInvoiceRows(tenants,null,null,retries)),query) : remote.data
  function change(key, value) {
    const next = new URLSearchParams(query)
    if (key !== 'page') {
      next.delete('page')
      next.delete('event')
    }
    if (value) next.set(key, value)
    else next.delete(key)
    setQuery(next, { replace: key === 'q' })
  }
  async function exportCsv() {
    if (exporting || invalid || !data?.canExport || loading || error) return
    setExporting(true)
    setFailure('')
    try {
      const { csv } = preview ? {csv:auditCsv(data.filtered)} : await userRequest('audit-logs/export', { data: Object.fromEntries(keys.map(key => [key, get(key)])) })
      if (preview) recordDemoAuditExport(new URLSearchParams(keys.map(key=>[key,get(key)])), data.filtered.length)
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'audit-logs.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      refresh(value => value + 1)
    } catch (problem) { setFailure(problem.message) }
    finally { setExporting(false) }
  }

  const select = (label, key, options, empty) => <label>{label}<select value={get(key) || (key === 'range' ? (preview ? 'all' : '30') : '')} onChange={event => change(key, event.target.value)}>
    {empty && <option value="">{empty}</option>}
    {options.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
  </select></label>
  return <div className="tenants-view tenant-directory super-tenants">
    <PageHeader title="Audit Logs" description="Review platform activity and recorded changes." />
    {denied ? <PageState type="error" message={auditDenied} /> : <>
      <dl className="phase-tenant-kpis four-column-kpis audit-kpis">{(preview ? previewMetrics : managedMetrics).map((name, index) => <div className="panel" key={name}><dt>{name}</dt><dd>{data?.metrics?.[index] ?? '—'}</dd></div>)}</dl>
      <section className="panel tenant-list-panel">
        <div className="tenant-filters phase-tenant-filters audit-filters">
          <AccessSearch label="Search actor, tenant, or action…" value={get('q')} change={value => change('q', value)} />
          {select('Category', 'category', auditCategories.map(value => [value, value]), 'All categories')}
          {select('Action', 'action', (data?.actions ?? []).map(value => [value, value]), 'All actions')}
          {select('Tenant', 'tenant', data?.tenants ?? [], 'All tenants')}
          {select('Date range', 'range', [...(preview ? [['all','All dates']] : []), ['1','Today'], ['7','Last 7 days'], ['30','Last 30 days'], ['custom','Custom range']])}
          {custom && ['from', 'to'].map(key => <label key={key}>{key === 'from' ? 'From' : 'To'}<input type="date" value={get(key)} onChange={event => change(key, event.target.value)} /></label>)}
          {select('Result', 'result', [['Success', 'Success'], ['Failed', 'Failed']], 'All')}
          <button className="tenant-primary" type="button" disabled={!data?.canExport || invalid || loading || exporting || Boolean(error)} onClick={exportCsv}><Download size={15} aria-hidden="true" /> Export CSV</button>
        </div>
        {invalid && <p className="form-error" role="alert">Choose a valid start and end date.</p>}
        {(error || failure) && <p className="form-error" role="alert">{error || failure}</p>}
        {!data && !invalid && !error && <PageState type="loading" message="Loading audit logs…" />}
        {!invalid && !error && data && <div aria-busy={Boolean(loading)}>
          <AuditTable key={get('event')} rows={data.rows} details initialEventId={get('event')} />
          <footer className="tenant-pagination"><span>{data.total} records · Page {data.page} of {data.pages}</span><div>
            <button type="button" disabled={loading || data.page <= 1} onClick={() => change('page', data.page - 1)}>Previous</button>
            <button type="button" disabled={loading || data.page >= data.pages} onClick={() => change('page', data.page + 1)}>Next</button>
          </div></footer>
        </div>}
      </section>
    </>}
  </div>
}
