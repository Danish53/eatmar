import { useState } from 'react'
import { userRequest } from './api.js'
import { UserDialog } from './UserAdminControls.jsx'
import { connectorTypes, integrationApi, keyScopes, webhookEvents, webhookProblem } from './integrationModel.js'

export function IntegrationForm({ initialType, tenants, existing, available, close, saved }) {
  const [type, setType] = useState(existing?.type ?? initialType)
  const [tenantId, setTenant] = useState(existing?.tenantId ?? '')
  const [folder, setFolder] = useState(existing?.destination ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tenant = tenants.find(row => row.id === tenantId)
  const approved = tenant?.erpSpec?.approved === true
  const destinations = tenant?.erpSpec?.destinations ?? []
  const formats = tenant?.erpSpec?.formats?.filter(value => ['JSON', 'XML'].includes(value))
  const path = existing ? integrationApi + '/' + encodeURIComponent(existing.id) : integrationApi
  const title = existing ? 'Edit Integration' : ({ key: 'Create API Key', webhook: 'Add Webhook' })[initialType] ?? 'Add Integration'

  async function submit(event) {
    event.preventDefault()
    if (!available || busy || !tenantId || !type) return
    const form = new FormData(event.currentTarget)
    const name = form.get('name')?.trim()
    if (!name) { setError('Enter a name.'); return }
    let config
    if (type === 'erp') {
      if (approved && !destinations.includes(folder)) { setError('Choose a folder or endpoint from the approved provider spec.'); return }
      config = { direction: form.get('direction'), transport: form.get('transport'), format: form.get('format'),
        destination: approved ? folder : null, polling: form.get('polling') }
    } else if (type === 'key') {
      const scopes = form.getAll('scopes').filter(scope => keyScopes.includes(scope))
      if (!scopes.length) { setError('Select at least one scope.'); return }
      config = { scopes, expiry: form.get('expiry') }
    } else {
      const url = form.get('url')?.trim()
      const problem = webhookProblem(url)
      const events = form.getAll('events').filter(value => webhookEvents.includes(value))
      if (problem || !events.length) { setError(problem || 'Select at least one event.'); return }
      config = { url, events }
    }
    setBusy(true)
    setError('')
    try {
      const result = await userRequest(path, { data: { action: existing ? 'edit' : 'create', type, tenantId, name, ...config } })
      saved(result, existing ? null : type)
    } catch (problem) { setError(problem.message) }
    finally { setBusy(false) }
  }

  const select = (label, name, options, initial) => <label>{label}<select key={name + options.map(([value]) => value).join('-')} name={name} defaultValue={initial}>
    {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
  </select></label>
  return <UserDialog title={title} showClose className="tenant-editor-dialog integration-form" label={type === 'erp' && !approved ? 'Save as Draft (spec pending)' : existing ? 'Save' : 'Create'}
    busy={busy} error={error} close={close} submit={submit} submitDisabled={!available || !type || !tenantId}>
    {!available && <p className="status-warning">Frontend preview. Saving requires a connected backend.</p>}
    {!existing && !initialType && <label>Type<select required value={type ?? ''} onChange={event => { setType(event.target.value); setError('') }}>
      <option value="">Select type</option>{connectorTypes.filter(([value]) => value !== 'key').map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>}
    {type === 'erp' && <label>Tenant<select value={tenantId} onChange={event => { setTenant(event.target.value); setFolder(''); setError('') }} disabled={Boolean(existing)} required>
      <option value="">Select tenant</option>{tenants.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>}
    {type && <label>{type === 'erp' ? 'Connection name' : type === 'key' ? 'Key name' : 'Name'}<input name="name" defaultValue={existing?.name ?? ''} maxLength={120} required /></label>}
    {type && type !== 'erp' && <label>Tenant<select value={tenantId} onChange={event => { setTenant(event.target.value); setError('') }} disabled={Boolean(existing)} required>
      <option value="">Select tenant</option>{tenants.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>}
    {type === 'erp' && <>
      <div className="integration-fields">
        {select('Direction', 'direction', [['ar', 'Inbound AR'], ['ap', 'Outbound AP']], existing?.direction ?? 'ar')}
        {select('Transport', 'transport', [['SFTP','SFTP'], ['API','API']], existing?.transport ?? 'SFTP')}
        {select('File format', 'format', (formats?.length ? formats : ['JSON','XML']).map(value => [value,value]), existing?.format ?? 'JSON')}
      </div>
      <p className="status-warning">Never code from unconfirmed folder names, file names or schemas — save as Draft (spec pending) until the vendor's approved spec is on file.</p>
      <label>Folder / Endpoint<input list="approved-integration-destinations" value={folder} onChange={event => setFolder(event.target.value)} disabled={!approved} required={approved} /></label>
      <datalist id="approved-integration-destinations">{destinations.map(value => <option key={value} value={value} />)}</datalist>
      {select('Polling', 'polling', [['15m','Every 15 min'], ['1h','Every hour'], ['1d','Daily']], existing?.polling ?? '1h')}
      <p className="tenant-muted">SSH key — {existing?.sshKeySet ? 'Set' : 'Not set'}. Configure credentials in the secure vault.</p>
    </>}
    {type === 'key' && <>
      <fieldset><legend>Scope</legend>{keyScopes.map(value => <label className="tenant-check" key={value}>
        <input type="checkbox" name="scopes" value={value} defaultChecked={value === 'Read invoices'} /> {value}
      </label>)}</fieldset>
      {select('Expiry', 'expiry', [['30d','30 days'], ['90d','90 days'], ['1y','1 year']], '90d')}
    </>}
    {type === 'webhook' && <>
      <label>URL<input name="url" type="url" required defaultValue={existing?.url ?? ''} maxLength={2048} /></label>
      <fieldset><legend>Events</legend>{webhookEvents.map(value => <label className="tenant-check" key={value}>
        <input type="checkbox" name="events" value={value} defaultChecked={existing?.events?.includes(value)} /> {value}
      </label>)}</fieldset>
      {!existing && <p className="tenant-muted">The server generates the signing secret on creation.</p>}
    </>}
  </UserDialog>
}

export function IntegrationReceipt({ receipt, close }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(receipt.value); setMessage('Copied.') }
    catch { setMessage('Select the value and copy it manually.') }
  }
  return <UserDialog title={receipt.type === 'key' ? 'API key' : 'Webhook secret'} label="Close" hideCancel showClose close={close}
    submit={event => { event.preventDefault(); close() }}>
    <p className="status-warning">Copy it now — you will not see it again.</p>
    <label>{receipt.type === 'key' ? 'API key' : 'Webhook secret'}<input readOnly value={receipt.value} autoComplete="off" spellCheck={false} /></label>
    <button type="button" className="tenant-secondary" onClick={copy}>Copy</button>
    {message && <p role="status">{message}</p>}
  </UserDialog>
}
