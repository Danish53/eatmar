import { useState } from 'react'
import { ArrowLeft, Eye, Landmark, Network, Plus } from 'lucide-react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { tenantCommercial } from '../features/billing/commercialModel.js'
import { planFeatureAllowed } from '../features/billing/PlanEntitlements.jsx'
import { useMonitoring } from '../features/monitoring.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { staticPreview } from '../app/previewMode.js'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import TenantPill from '../features/tenants/TenantPill.jsx'
import { AccessSearch, AccessTabs } from '../features/users/AccessControls.jsx'
import AuditTable from '../features/users/AuditTable.jsx'
import ApiKeysPanel from '../features/users/ApiKeysPanel.jsx'
import { IntegrationForm, IntegrationReceipt } from '../features/users/IntegrationForms.jsx'
import { userRequest } from '../features/users/api.js'
import { useUserData } from '../features/users/useUserData.js'
import { UserDialog, userDate } from '../features/users/UserAdminControls.jsx'
import { activationBlocker, connectorStatus, connectorStatuses, connectorTypes, connectorUrl, integrationApi, integrationPath, integrationTabs, typeLabel } from '../features/users/integrationModel.js'
import '../styles/tenantDirectory.css'
import '../styles/integrations.css'

const dash = '—'
const previewNote = 'Frontend preview. Connector setup requires a backend.'
const subtitle = 'Manage ERP, API, webhook and SFTP connections.'
const detailTabs = [['overview', 'Overview'], ['runs', 'Runs & Errors'], ['audit', 'Audit']]
const column = (id, label, render) => ({ id, label, render: render ?? (row => row[id] ?? dash) })
const dateColumn = (id, label) => column(id, label, row => userDate(row[id]))
const typeButtons = { all: 'Add Integration', erp: 'Add Integration', key: 'Create API Key', webhook: 'Add Webhook' }
const actionLabels = { test: 'Test connection', activate: 'Activate', disconnect: 'Disconnect', rotate: 'Rotate', revoke: 'Revoke',
  pause: 'Pause', resume: 'Resume', delete: 'Delete', retry: 'Retry' }
const reasonActions = ['disconnect', 'revoke']

function Status({ row }) {
  const { value, reason } = connectorStatus(row)
  return <><TenantPill value={value} />{reason && <small className="tenant-muted integration-status-note">{reason}</small>}</>
}

function ConnectorList({ data, error, preview, filters, change, add, planNotice, health, tenants }) {
  const tab = integrationTabs.some(([id]) => id === filters.get('typeTab')) ? filters.get('typeTab') : 'all'
  const type = tab === 'all' ? filters.get('type') ?? '' : tab
  const query = (filters.get('q') ?? '').trim().toLowerCase()
  const status = filters.get('status') ?? '', tenant = filters.get('tenant') ?? ''
  const draft = { id: 'DEMO-ERP-DRAFT', name: 'ERP & SFTP', type: 'erp', status: 'Draft', reason: 'Draft — spec pending', draft: true }
  const rows = (preview && isTenantPreview() ? [draft] : data?.rows ?? []).filter(row => row.type !== 'key' && (!type || row.type === type) && (!status || connectorStatus(row).value === status) &&
    (!tenant || row.tenantId === tenant) && [row.name, row.tenant, typeLabel(row.type)].some(value => String(value ?? '').toLowerCase().includes(query)))
  const pages = Math.max(1, Math.ceil(rows.length / 10))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(filters.get('page')) || 1)))
  const tenantColumn = column('tenant', 'Tenant')
  const state = column('status', 'Status', row => <Status row={row} />)
  const eye = column('actions', 'Actions', row => row.draft ? <button type="button" className="tenant-row-action" disabled aria-label="View draft"><Eye size={15} aria-hidden="true" /></button> : <Link className="tenant-row-action" to={connectorUrl(row.id)}
    title="View" aria-label={'View ' + row.name}><Eye size={15} aria-hidden="true" /></Link>)
  const columns = tab === 'key' ? [column('name', 'Key name'), tenantColumn, dateColumn('createdAt', 'Created'), dateColumn('lastUsed', 'Last used'), state, eye]
    : tab === 'webhook' ? [column('name', 'Webhook'), tenantColumn, column('url', 'URL'), column('events', 'Events', row => row.events?.join(', ') || dash),
      state, dateColumn('lastDelivery', 'Last delivery'), eye]
      : [column('name', 'Connector'), tenantColumn, column('type', 'Type', row => typeLabel(row.type)), state, dateColumn('lastRun', 'Last run'),
        dateColumn('lastSuccess', 'Last success'), dateColumn('lastFailure', 'Last failure'), eye]
  const select = (label, key, value, options, empty) => <label>{label}<select value={value} onChange={event => change(key, event.target.value)}>
    <option value="">{empty}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>
  return <>
    <PageHeader title="Integrations" description={subtitle} actions={!planNotice && (data?.capabilities?.create || !data) &&
      <button type="button" className="tenant-primary" onClick={() => add(tab === 'all' ? null : tab)}><Plus size={15} aria-hidden="true" /> {typeButtons[tab]}</button>} />
    <AccessTabs label="Integration sections" tabs={integrationTabs} active={tab} href={value => integrationPath + '?' + new URLSearchParams({ ...(filters.get('tenant') ? {tenant:filters.get('tenant')} : {}), ...(value==='all'?{}:{typeTab:value}) })} />
    {tab === 'all' && <div className="integration-platform">
      {[['peppol', 'Peppol Network', Network], ['fta', 'FTA Reporting', Landmark]].map(([key, name, Icon]) => <section className="panel tenant-record-content integration-platform-card" key={key}>
        <span className="integration-platform-icon"><Icon size={16} aria-hidden="true" /></span>
        <div><h2>{name}</h2><p className="tenant-muted">Status: {health.find(service => service.id === key)?.status}</p></div>
      </section>)}
    </div>}
    {planNotice ? <section className="panel tenant-record-content"><PageState message={planNotice} /></section> : <section className="panel tenant-list-panel">
      <div className="tenant-filters phase-tenant-filters">
        <AccessSearch label="Search integrations" value={filters.get('q') ?? ''} change={value => change('q', value)} />
        {tab === 'all' && select('Type', 'type', type, connectorTypes.filter(([id]) => id !== 'key'), 'All')}
        {select('Status', 'status', status, connectorStatuses.map(value => [value, value]), 'All')}
        {select('Tenant', 'tenant', tenant, tenants.map(row => [row.id, row.name]), 'All tenants')}
      </div>
      {!preview && error && <p className="form-error integration-note" role="alert">Could not load integrations.</p>}
      <DataTable className="tenant-table integration-table" label="Integrations" rows={rows.slice((page - 1) * 10, page * 10)}
        columns={columns} emptyMessage={preview || data ? 'No integrations configured yet.' : error ? 'Integrations could not be loaded.' : 'Loading integrations…'} />
      {data && <footer className="tenant-pagination"><span>{rows.length} records · Page {page} of {pages}</span><div>
        <button type="button" disabled={page <= 1} onClick={() => change('page', page - 1)}>Previous</button>
        <button type="button" disabled={page >= pages} onClick={() => change('page', page + 1)}>Next</button>
      </div></footer>}
    </section>}
  </>
}

function ConnectorDetail({ data, filters, open, edit, loading }) {
  const { connector: row } = data
  const tab = detailTabs.some(([key]) => key === filters.get('tab')) ? filters.get('tab') : 'overview'
  const locked = row.grantStatus === 'Revoked' || ['Suspended', 'Archived'].includes(row.tenantStatus)
  const blocker = activationBlocker(row)
  const capabilities = new Set(row.actions ?? [])
  const history = row.hasHistory !== false || Boolean(row.runCount || row.deliveryCount || row.runs?.length)
  const canDelete = !history && (row.type === 'webhook' || row.type === 'erp' && row.draft === true)
  const hasApprovedConfig = row.type !== 'erp' || row.specApproved && (row.transport !== 'SFTP' || row.sshKeySet)
  const canTest = !locked && !row.draft && capabilities.has('test') && hasApprovedConfig
  const command = (action, disabled = false, title) => <button type="button" className={action === 'activate' ? 'tenant-primary' : 'tenant-secondary'}
    disabled={disabled || loading} title={title} onClick={() => open(action)}>{action === 'test' && row.type === 'webhook' ? 'Test' : actionLabels[action]}</button>
  const overview = [
    ['Tenant', row.tenant], ['Type', typeLabel(row.type)], ['Name', row.name],
    ...(row.type === 'erp' ? [
      ['Direction', row.direction === 'ar' ? 'Inbound AR' : row.direction === 'ap' ? 'Outbound AP' : dash], ['Transport', row.transport],
      ['File format', row.format], ['Folder / Endpoint', row.destination], ['Polling', ({'15m':'Every 15 min','1h':'Every hour','1d':'Daily'})[row.polling]],
      ['Approved provider spec', row.specApproved ? 'Received' : 'Pending'], ...(row.transport === 'SFTP' ? [['SSH key', row.sshKeySet ? 'Set' : 'Not set']] : []),
    ] : row.type === 'key' ? [
      ['Key ending', typeof row.last4 === 'string' ? row.last4.slice(-4) : dash], ['Scope', row.scopes?.join(', ')],
      ['Expiry', row.expiresAt ? userDate(row.expiresAt) : row.expiry === 'none' ? 'No expiry' : dash], ['Last used', userDate(row.lastUsed)],
    ] : [['URL', row.url], ['Events', row.events?.join(', ')], ['Last delivery', userDate(row.lastDelivery)]]),
    ['Status', <Status row={row} />], ['Test result', row.testResult], ['Created', userDate(row.createdAt)],
    ['Last run', userDate(row.lastRun)], ['Last success', userDate(row.lastSuccess)], ['Last failure', userDate(row.lastFailure)],
  ]
  const runColumns = [dateColumn('at', 'Date/Time'), column('direction', 'Direction'), column('reference', 'File / Event'),
    column('result', 'Result', run => <TenantPill value={run.result} />),
    column('error', 'Error', run => run.result === 'Failed' ? run.error || 'Error details unavailable.' : dash),
    column('retry', 'Retry', run => run.result === 'Failed' && run.retryAvailable === true && hasApprovedConfig && !locked && !loading && capabilities.has('retry') ?
      <button type="button" className="tenant-link-button" onClick={() => open('retry', run)}>Retry</button> : dash)]
  return <>
    <Link className="tenant-back" to={integrationPath}><ArrowLeft size={15} aria-hidden="true" /> Back to integrations</Link>
    <PageHeader title={row.name} actions={<div className="tenant-actions">
      {capabilities.has('edit') && !locked && !loading && row.type !== 'key' && <button className="tenant-secondary" type="button" onClick={edit}>Edit</button>}
      {row.type !== 'key' && command('test', !canTest, !canTest ? blocker : undefined)}
      {row.type !== 'key' && connectorStatus(row).value !== 'Connected' && command('activate', Boolean(blocker) || locked || !capabilities.has('activate'), blocker)}
      {['disconnect', 'rotate', 'revoke', 'pause', 'resume', 'delete'].filter(action => capabilities.has(action) && (action !== 'delete' || canDelete))
        .map(action => <div key={action}>{command(action, locked && ['rotate','resume'].includes(action) || action === 'resume' && Boolean(blocker), action === 'resume' ? blocker : undefined)}</div>)}
    </div>} />
    {row.type !== 'key' && connectorStatus(row).value !== 'Connected' && blocker && <p className="tenant-muted">{blocker}{row.testResult !== 'Pass' && blocker !== 'Test must pass first.' ? ' Test must pass first.' : ''}</p>}
    <section className="panel tenant-record-body">
      <AccessTabs label="Integration detail sections" tabs={detailTabs} active={tab} href={value => '?tab=' + value} />
      <div className="tenant-record-content">
        {tab === 'overview' && <>
          <dl className="tenant-facts integration-record">{overview.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value || dash}</dd></div>)}</dl>
          {row.testResult === 'Fail' && <p className="form-error" role="alert">{row.testError || 'Test error details unavailable.'}</p>}
        </>}
        {tab === 'runs' && <DataTable className="tenant-table integration-table" label="Runs & Errors" rows={(row.runs ?? []).slice(0, 20)}
          emptyMessage="No records yet" columns={runColumns.map(item => item.id !== 'reference' ? item : {
            ...item, render: run => <>{run.reference ?? dash}<small className="tenant-muted integration-status-note">Delivery: {run.deliveryStatus ?? 'Unavailable'}</small>
              <small className="tenant-muted integration-status-note">FTA/TDD: {run.ftaStatus ?? 'Unavailable'}</small></>,
          })} />}
        {tab === 'audit' && <AuditTable label="Integration audit" rows={(row.audit ?? []).slice(0, 10)} />}
      </div>
    </section>
  </>
}

export default function IntegrationsPage() {
  const localTenants = useLocalTenants()
  const { connectorId } = useParams()
  const [filters, setFilters] = useSearchParams()
  const [revision, refresh] = useState(0)
  const [form, setForm] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const { health } = useMonitoring(isTenantPreview() || staticPreview, revision)
  const path = connectorId ? integrationApi + '/' + encodeURIComponent(connectorId) : integrationApi
  const { data, error, loading } = useUserData(staticPreview ? null : path, revision, path)
  const scopedTenant = isTenantPreview() ? filters.get('tenant') : null
  const { plan } = scopedTenant ? tenantCommercial(readCommercial(),scopedTenant) : {}
  const feature = { webhook:'Webhooks', erp:'ERP & SFTP' }[filters.get('typeTab')]
  const planNotice = scopedTenant && feature && !planFeatureAllowed(plan,feature) ? plan?.code==='START' ? 'Not included in your plan (Starter). Upgrade to Group to use this.' : 'Activate a plan to use this feature.' : ''
  const preview = isTenantPreview() || staticPreview || error === 'Operation not found.' || error === 'User management API is unavailable.'
  const tenants = data?.tenants ?? (preview ? localTenants : [])

  function change(key, value) {
    const next = new URLSearchParams(filters)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setFilters(next, { replace: key === 'q' })
  }

  function saved(result, type) {
    setForm(null)
    setConfirmation(null)
    if ((type === 'key' || type === 'webhook') && typeof result?.oneTimeSecret === 'string' && result.oneTimeSecret) {
      setReceipt({ type, value: result.oneTimeSecret })
    }
    refresh(value => value + 1)
  }

  async function confirm(event) {
    event.preventDefault()
    if (busy) return
    const { action, run } = confirmation
    const reason = new FormData(event.currentTarget).get('reason')?.trim()
    if (reasonActions.includes(action) && !reason) { setFailure('Enter a reason.'); return }
    setBusy(true)
    setFailure('')
    try {
      const result = await userRequest(path, { data: { action, ...(run ? { runId: run.id } : {}), ...(reason ? { reason } : {}) } })
      saved(result, action === 'rotate' ? 'key' : null)
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }

  if (connectorId && data?.connector?.type === 'key') return <Navigate replace to={integrationPath + '?typeTab=key'} />
  if (!connectorId && filters.get('typeTab') === 'key') return <div className="tenants-view tenant-directory super-tenants integrations-workspace">
    <ApiKeysPanel {...{ tenants, health, preview: isTenantPreview() || staticPreview, data, error, filters, change }} refresh={() => refresh(value => value + 1)} />
  </div>

  return <div className="tenants-view tenant-directory super-tenants integrations-workspace">
    {connectorId ? data?.connector ?
      <ConnectorDetail key={connectorId} data={data} filters={filters} loading={loading} edit={() => setForm({ existing: data.connector })}
        open={(action, run) => { setFailure(''); setConfirmation({ action, run }) }} /> : <>
        <Link className="tenant-back" to={integrationPath}><ArrowLeft size={15} /> Back to integrations</Link>
        <PageHeader title="Integrations" description={subtitle} />
        <PageState type={preview ? 'empty' : error ? 'error' : 'loading'} message={preview ? previewNote : error ? 'Could not load this integration.' : 'Loading integration…'} />
      </> : <ConnectorList health={health} data={data} tenants={tenants} error={error} preview={preview} planNotice={planNotice} filters={filters} change={change} add={initialType => setForm({ initialType })} />}
    {form && <IntegrationForm {...form} tenants={tenants} available={Boolean(path && data && (form.existing || data.capabilities?.create))}
      close={() => setForm(null)} saved={saved} />}
    {receipt && <IntegrationReceipt receipt={receipt} close={() => setReceipt(null)} />}
    {confirmation && <UserDialog title={actionLabels[confirmation.action]} label={actionLabels[confirmation.action]} showClose
      close={() => setConfirmation(null)} error={failure} busy={busy} submit={confirm}>
      <p>{confirmation.run?.reference ?? data.connector.name}</p>
      {confirmation.action === 'rotate' && <p className="tenant-muted">The old key remains valid for 24 hours after rotation.</p>}
      {reasonActions.includes(confirmation.action) && <label>Reason<textarea name="reason" required maxLength={500} rows={3} /></label>}
    </UserDialog>}
  </div>
}
