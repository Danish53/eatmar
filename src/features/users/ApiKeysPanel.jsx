import { useState } from 'react'
import { Eye, LockKeyhole, Plus } from 'lucide-react'
import { PageHeader } from '../../components/FoundationUI.jsx'
import DataTable from '../../components/DataTable.jsx'
import TenantPill from '../tenants/TenantPill.jsx'
import { AccessSearch, AccessTabs } from './AccessControls.jsx'
import { UserDialog, userDate } from './UserAdminControls.jsx'
import { integrationApi, integrationPath, integrationTabs, keyScopes } from './integrationModel.js'
import { userRequest } from './api.js'
import { recordDemoChange } from './demoAudit.js'
import './apiKeys.css'

const storageKey = 'asp-test-api-keys'
const expiries = [['30d', '30 days'], ['90d', '90 days'], ['1y', '1 year']]
const day = 86_400_000
const column = (id, label, render) => ({ id, label, render })
const rowStatus = row => row.status === 'Revoked' ? 'Revoked' : Date.parse(row.expiresAt) <= Date.now() ? 'Expired' : row.status ?? 'Active'
function readKeys() {
  try { return JSON.parse(sessionStorage.getItem(storageKey) ?? '[]') } catch { return [] }
}
function expiryDate(value, now) {
  if (value !== '1y') return new Date(now + Number.parseInt(value, 10) * day).toISOString()
  const date = new Date(now)
  date.setUTCFullYear(date.getUTCFullYear() + 1)
  return date.toISOString()
}
function createSecret() {
  return 'test_' + Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')
}

function CredentialPanel({ receipt, close }) {
  const [notice, setNotice] = useState('')
  async function copy(label, value) {
    try { await navigator.clipboard.writeText(value); setNotice(label + ' copied.') }
    catch { setNotice('Select and copy the value manually.') }
  }
  return <UserDialog title="API credentials" label="Done" hideCancel showClose close={close} submit={event => { event.preventDefault(); close() }}>
    <p className="status-warning">Copy the Secret Token now — you will not see it again.</p>
    {receipt.preview && <p className="tenant-muted">Test credentials for this demo only.</p>}
    {[['Client ID', receipt.clientId], ['Secret Token', receipt.secret]].map(([label, value]) => <div className="api-credential" key={label}>
      <label>{label}<input readOnly value={value} /></label>
      <button className="tenant-secondary" type="button" aria-label={'Copy ' + label} onClick={() => copy(label, value)}>Copy</button>
    </div>)}
    {receipt.oldValidUntil && <p className="tenant-muted">{receipt.preview ? 'Previous token grace period ends' : 'Previous token remains valid until'} {userDate(receipt.oldValidUntil)}.</p>}
    {notice && <p role="status">{notice}</p>}
  </UserDialog>
}

export default function ApiKeysPanel({ tenants, health, preview, data, error, filters, change, refresh }) {
  const [local, setLocal] = useState(readKeys)
  const [dialog, open] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const tenantName = row => row.tenantName ?? row.tenant ?? tenants.find(tenant => tenant.id === row.tenantId)?.name ?? '—'
  const activeTenants = tenants.filter(row => row.status === 'Active' && (row.grant?.status ?? row.grantStatus) !== 'Revoked')
  const all = preview ? local : (data?.rows ?? []).filter(row => row.type === 'key')
  const search = (filters.get('q') ?? '').trim().toLowerCase()
  const rows = all.filter(row => (!filters.get('tenant') || filters.get('tenant') === row.tenantId)
    && (!filters.get('status') || filters.get('status') === rowStatus(row))
    && [row.name, tenantName(row), row.clientId].some(value => String(value ?? '').toLowerCase().includes(search)))
  const canCreate = preview || data?.capabilities?.create
  function show(type, row) { setReason(''); setFailure(''); open({ type, row }) }
  function saveLocal(next) {
    sessionStorage.setItem(storageKey, JSON.stringify(next))
    setLocal(next)
  }
  async function submit(event) {
    event.preventDefault()
    if (busy || !dialog) return
    const form = new FormData(event.currentTarget)
    const { type, row } = dialog
    setBusy(true)
    setFailure('')
    try {
      const name = String(form.get('name') ?? '').trim()
      const tenantId = form.get('tenantId')
      const scopes = form.getAll('scopes').filter(scope => keyScopes.includes(scope))
      const expiry = form.get('expiry')
      if (type === 'create' && (!canCreate || !name || !activeTenants.some(tenant => tenant.id === tenantId) || !scopes.length || !expiries.some(([id]) => expiry === id))) throw new Error('Choose an active tenant, at least one scope and an expiry.')
      if (type === 'revoke' && !reason.trim()) throw new Error('Enter a reason.')
      let result
      if (preview) {
        const now = Date.now()
        const at = new Date(now).toISOString()
        const token = type === 'revoke' ? '' : createSecret()
        const next = type === 'create' ? { id: crypto.randomUUID(), clientId: 'test-client-' + crypto.randomUUID(), name, tenantId, scopes, createdAt: at, expiresAt: expiryDate(expiry, now), secretLast4: token.slice(-4), status: 'Active' }
          : type === 'rotate' ? { ...row, secretLast4: token.slice(-4), oldValidUntil: new Date(now + day).toISOString() }
            : { ...row, status: 'Revoked', revokedAt: at, oldValidUntil: null }
        saveLocal(type === 'create' ? [next, ...local] : local.map(item => item.id === next.id ? next : item))
        if (type === 'revoke') recordDemoChange({ id: crypto.randomUUID(), at, actor: 'Preview Super Admin', action: 'API key revoked',
          tenantId: row.tenantId, resourceId: row.id, before: { Status: rowStatus(row) }, after: { Status: 'Revoked' }, reason: reason.trim() }, 'System', tenantName(row))
        result = { clientId: next.clientId, oneTimeSecret: token, oldValidUntil: next.oldValidUntil }
      } else {
        result = await userRequest(type === 'create' ? integrationApi : integrationApi + '/' + encodeURIComponent(row.id), {
          data: type === 'create' ? { action: 'create', type: 'key', name, tenantId, scopes, expiry } : { action: type, reason: reason.trim() },
        })
        refresh()
      }
      if (type !== 'revoke' && result?.oneTimeSecret && (result.clientId ?? row?.clientId)) setReceipt({
        clientId: result.clientId ?? row.clientId, secret: result.oneTimeSecret, oldValidUntil: result.oldValidUntil, preview,
      })
      open(null)
    } catch (problem) { setFailure(problem.message) }
    finally { setBusy(false) }
  }
  const selected = dialog?.row
  const commands = row => {
    const capabilities = row.capabilities ?? data?.capabilities ?? {}
    return { rotate: (preview || capabilities.rotate) && rowStatus(row) === 'Active' && (!preview || activeTenants.some(tenant => tenant.id === row.tenantId)), revoke: (preview || capabilities.revoke) && rowStatus(row) !== 'Revoked' }
  }
  return <>
    <PageHeader title="Integrations" description="Manage ERP, API, webhook and SFTP connections."
      actions={canCreate && <button type="button" className="tenant-primary" onClick={() => show('create')}><Plus size={15} aria-hidden="true" /> Create API Key</button>} />
    <AccessTabs label="Integration sections" tabs={integrationTabs} active="key" href={value => integrationPath + '?' + new URLSearchParams({ ...(value === 'all' ? {} : { typeTab: value }), ...(filters.get('tenant') ? { tenant: filters.get('tenant') } : {}) })} />
    <section className="panel tenant-record-content integration-platform-card">
      <span className="integration-platform-icon"><LockKeyhole size={16} aria-hidden="true" /></span>
      <div><h2>Peppol & FTA platform credentials</h2><p className="tenant-muted">Peppol · Status: {health.find(row => row.id === 'peppol')?.status ?? 'Unavailable'} · FTA · Status: {health.find(row => row.id === 'fta')?.status ?? 'Unavailable'}</p></div>
    </section>
    <section className="panel tenant-list-panel">
      <div className="tenant-filters phase-tenant-filters">
        <AccessSearch label="Search API keys" value={filters.get('q') ?? ''} change={value => change('q', value)} />
        <label>Tenant<select value={filters.get('tenant') ?? ''} onChange={event => change('tenant', event.target.value)}><option value="">All tenants</option>{tenants.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Status<select value={filters.get('status') ?? ''} onChange={event => change('status', event.target.value)}><option value="">All</option>{['Active', 'Revoked', 'Expired'].map(status => <option key={status}>{status}</option>)}</select></label>
      </div>
      <DataTable label="API keys" className="tenant-table phase-tenant-table" rows={rows} emptyMessage={!preview && error ? 'Could not load API keys.' : 'No API keys yet.'} columns={[
        column('name', 'Key name'), column('tenant', 'Tenant', tenantName), column('clientId', 'Client ID', row => row.clientId ?? '—'),
        column('secret', 'Last 4 of secret', row => row.secretLast4 ? '••••' + row.secretLast4 : '—'),
        column('scopes', 'Scopes', row => row.scopes?.join(', ') || '—'), column('createdAt', 'Created', row => userDate(row.createdAt)),
        column('lastUsed', 'Last used', row => userDate(row.lastUsed)), column('expiresAt', 'Expires', row => userDate(row.expiresAt)),
        column('status', 'Status', row => <TenantPill value={rowStatus(row)} />),
        column('actions', 'Actions', row => <div className="tenant-actions api-key-actions">
          <button type="button" className="tenant-row-action" aria-label={'View ' + row.name} onClick={() => show('view', row)}><Eye size={15} aria-hidden="true" /></button>
          {commands(row).rotate && <button type="button" className="tenant-link-button" onClick={() => show('rotate', row)}>Rotate</button>}
          {commands(row).revoke && <button type="button" className="tenant-link-button" onClick={() => show('revoke', row)}>Revoke</button>}
        </div>),
      ]} />
    </section>
    {dialog?.type === 'create' && <UserDialog title="Create API Key" label="Create" showClose close={() => open(null)} busy={busy} error={failure} submit={submit}>
      <label>Key name<input name="name" required maxLength={120} /></label>
      <label>Tenant<select name="tenantId" required defaultValue={filters.get('tenant') ?? ''}><option value="">Select tenant</option>{tenants.map(row => <option key={row.id} value={row.id} disabled={!activeTenants.includes(row)}>{row.name}</option>)}</select></label>
      <fieldset><legend>Scopes</legend>{keyScopes.map(scope => <label key={scope} className="tenant-check"><input type="checkbox" name="scopes" value={scope} defaultChecked={scope === 'Read invoices'} /> {scope}</label>)}</fieldset>
      <label>Expires<select name="expiry" defaultValue="90d">{expiries.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    </UserDialog>}
    {dialog?.type === 'view' && <UserDialog title={selected.name} label="Done" showClose hideCancel close={() => open(null)} submit={event => { event.preventDefault(); open(null) }}>
      <dl className="tenant-facts">{[['Tenant', tenantName(selected)], ['Client ID', selected.clientId], ['Last 4 of secret', selected.secretLast4 ? '••••' + selected.secretLast4 : '—'],
        ['Scopes', selected.scopes?.join(', ')], ['Expires', userDate(selected.expiresAt)], ['Status', rowStatus(selected)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
    </UserDialog>}
    {['rotate', 'revoke'].includes(dialog?.type) && <UserDialog title={dialog.type === 'rotate' ? 'Rotate API Key' : 'Revoke API Key'} label={dialog.type === 'rotate' ? 'Rotate' : 'Revoke'} showClose close={() => open(null)}
      busy={busy} error={failure} submit={submit} submitDisabled={dialog.type === 'revoke' && !reason.trim()}>
      <p>{selected.name}</p>
      {dialog.type === 'rotate' ? <p className="tenant-muted">The old token remains valid for 24 hours.</p>
        : <label>Reason<textarea required rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>}
    </UserDialog>}
    {receipt && <CredentialPanel receipt={receipt} close={() => setReceipt(null)} />}
  </>
}

