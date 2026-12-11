import { useState } from 'react'
import { invoiceTrn } from '../tenants/taxGroup.js'
import { AlertTriangle, ArrowLeft, Check, Circle, CircleDot, Eye, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import '../../styles/tenantDetailDesign.css'
import DataTable from '../../components/DataTable.jsx'
import { CopyValue, DetailCard, DetailFacts } from '../tenants/TenantDetailCards.jsx'
import TenantPill from '../tenants/TenantPill.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { auditTime } from '../users/auditModel.js'
import { ftaRetryAllowed, tddEvidence } from './ftaModel.js'
import { canInspect, ftaIncomplete, isDraft, list, mask, normalized, text } from './invoiceMonitoring.js'
import { documentLabels, downloadEvidence, encodeCsv, invoiceDate, invoiceMoney, invoiceStatus, tenantInvoicePath, transportStatus } from './invoicePresentation.js'

const tabs = [['overview', 'Overview'], ['parties', 'Parties'], ['lines', 'Line Items'], ['xml', 'Original XML'], ['validation', 'Validation'], ['peppol', 'Peppol Delivery'], ['fta', 'FTA Reporting'], ['activity', 'Activity & Logs']]
const aliases = { summary: 'overview', entity: 'parties', transport: 'peppol', logs: 'activity', retries: 'fta', audit: 'activity' }

const dash = '—'
const col = (id, label, render, className) => ({ id, label, render: render ?? (row => text(row[id]) || dash), className })
const moneyCell = (id, label, render) => col(id, label, render, 'invoice-number-cell')
const identity = party => {
  const id = party?.participantId ?? party?.participant
  if (/^0235[:-]?\d{10}$/.test(id)) return '0235:' + id.slice(-10)
  return /^\d{4}:[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(id) ? id : undefined
}
const address = value => typeof value === 'string' ? value : value ? [value.street, value.city, value.emirate, value.country].filter(Boolean).join(', ') : null
const newest = rows => [...rows].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0))

function EvidenceTable({ label, rows, columns, empty = 'No records yet' }) {
  return <DataTable label={label} className="tenant-table invoice-redesign-table" columns={columns} rows={list(rows)}
    rowKey={(row, index) => row.id ?? index} emptyMessage={empty} />
}

function Section({ title, action, children }) {
  return <div className="invoice-section"><DetailCard title={title} action={action}>{children}</DetailCard></div>
}

function Timeline({ row, canSeeFta }) {
  const confirmed = canSeeFta && row.reporting === 'Confirmed'
  const rejected = canSeeFta && ['Rejected', 'Withdrawn'].includes(row.reporting)
  const reported = canSeeFta && ['Reported', 'Confirmed'].includes(row.reporting)
  const draft = isDraft(row)
  const steps = draft ? [['Draft', 'Current'], ['Validated', 'Not reached'], ['Peppol Delivered', 'Not reached'], ['FTA Reported', 'Not reached'], ['FTA Confirmed', 'Not reached']] : [
    ['Created', 'Done'],
    ['Validated', normalized(row.validation) === 'failed' ? 'Failed' : normalized(row.validation) === 'passed' ? 'Done' : 'Current'],
    ['Peppol Delivered', row.exchange === 'Failed' ? 'Failed' : row.exchange === 'Delivered' ? 'Done' : normalized(row.validation) === 'passed' ? 'Current' : 'Not reached'],
    ['FTA Reported', rejected ? 'Failed' : reported ? 'Done' : canSeeFta && (row.exchange === 'Delivered' || row.reporting === 'Reporting') ? 'Current' : 'Not reached'],
    ['FTA Confirmed', confirmed ? 'Done' : reported ? 'Current' : 'Not reached'],
  ]
  const icons = { Done: Check, Failed: X, Current: CircleDot, 'Not reached': Circle }
  return <DetailCard title="Invoice Status Timeline"><ol className="invoice-status-steps">{steps.map(([label, status]) => {
    const Icon = icons[status]
    return <li key={label} data-status={status}><Icon size={18} aria-hidden="true" /><strong>{label}</strong><small>{status}</small></li>
  })}</ol></DetailCard>
}

function Party({ title, record, preview }) {
  return <DetailCard title={title}><DetailFacts values={[
    ['Name', record?.name], ['TRN', preview ? record?.trn : mask(record?.trn)],
    ['Peppol Participant ID', <CopyValue value={identity(record)} label={title + ' Participant ID'} />],
    ['Address', address(record?.address)], ['Contact', record?.contactName ?? record?.phone], ['Email', record?.email],
  ]} /></DetailCard>
}

function XmlViewer({ row, account, preview, onValidation, validating, validationMessage }) {
  const [message, setMessage] = useState('')
  const canRead = row.demo ? preview : row.capabilities?.viewOriginal === true && canInspect(account, false, 'invoices:export')
  const canDownload = row.demo ? preview : row.capabilities?.downloadOriginal === true && canInspect(account, false, 'invoices:export')
  const xml = canRead ? text(row.originalXml?.content) : ''
  async function copy() {
    try { await navigator.clipboard.writeText(xml); setMessage('XML copied.') }
    catch { setMessage('Clipboard access is unavailable.') }
  }
  const filename = (row.number ?? row.id) + (row.demo ? '-demo.xml' : '.xml')
  return <Section title="Original XML" action={xml && <div className="tenant-actions">
    {canDownload && <button type="button" className="tenant-secondary" onClick={() => downloadEvidence(filename, 'application/xml', xml)}>{row.demo ? 'Download demo XML' : 'Download XML'}</button>}
    <button type="button" className="tenant-secondary" onClick={copy}>Copy XML</button>
    {row.demo && <button type="button" className="tenant-secondary" disabled={validating} onClick={onValidation}>{validating ? 'Validating…' : 'Validate'}</button>}
  </div>}>
    {row.demo && <p className="tenant-muted">TEST / DEMO XML — never send to Peppol or FTA</p>}
    {message && <p role="status">{message}</p>}
    {validationMessage && <p role="status">{validationMessage}</p>}
    {xml ? <div className="invoice-xml-lines" tabIndex={0} role="region" aria-label="Original XML source"><ol>{xml.trimEnd().split('\n').map((line, index) => <li key={index}><code>{line}</code></li>)}</ol></div>
      : <p className="invoice-empty">Original XML is unavailable for this invoice.</p>}
  </Section>
}

export default function InvoiceEvidencePage({ row, back, params, account, preview, retry, tenant }) {
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [validation, setValidation] = useState(null)
  const [checking, setChecking] = useState(false)
  const [validationMessage, setValidationMessage] = useState('')
  const requested = params.get('tab')
  const tab = tabs.find(([id]) => id === (aliases[requested] ?? requested))?.[0] ?? 'overview'
  const tabLink = id => '?' + new URLSearchParams({ ...Object.fromEntries(params), tab: id })
  const can = permission => canInspect(account, preview, permission)
  const canSeeFta = can('fta:view')
  const retryAllowed = canSeeFta && can('fta:retry') && ftaRetryAllowed(row, preview)
  const formatMoney = value => invoiceMoney(value, row.currency)
  const fta = tddEvidence(row)
  const seller = row.supplier ?? {}
  const buyer = row.buyer ?? {}
  const transport = row.transport ?? {}
  const docCode = row.invoiceTypeCode ?? row.documentTypeCode ?? Object.keys(documentLabels).find(code => documentLabels[code] === row.invoiceType)
  const documentType = docCode ? [docCode, documentLabels[docCode] ?? row.invoiceType].filter(Boolean).join(' · ') : row.invoiceType
  const lines = list(row.lines ?? row.lineItems)
  const taxRows = list(row.taxBreakdown ?? row.taxSummary)
  const taxes = taxRows.length ? taxRows : lines.length && lines.every(line => line.taxRate != null && line.taxRate === lines[0].taxRate && line.taxCategory === lines[0].taxCategory) && row.tax != null && row.net != null ?
    [{ category: lines[0].taxCategory, rate: lines[0].taxRate, taxable: row.net, tax: row.tax }] : []
  const checks = validation?.checks ?? Object.entries({ Mapping: row.validationEvidence?.mapping, Schema: row.validationEvidence?.schema,
    'Business rules': row.validationEvidence?.businessRules }).filter(([, result]) => result).map(([name, result]) => ({ name, result }))
  const issues = validation?.issues ?? list(row.validationEvidence?.issues ?? row.validationIssues)
  const retryRows = newest(list(row.retryHistory))
  const ftaHistory = list(row.reportingHistory ?? row.reportingEvidence?.history)
  const attempts = newest([
    ...(ftaHistory.length ? ftaHistory : fta.submitted ? [{ at: fta.submitted, attempt: 1, status: fta.confirmedAt ? 'Confirmed' : fta.error || row.reportingEvidence?.errorCode ? 'Rejected' : row.reporting, response: fta.confirmation ?? row.reportingEvidence?.safeDetails ?? row.reportingEvidence?.acknowledgement }] : []),
    ...retryRows.filter(attempt => !ftaHistory.some(prior => prior.at === attempt.at)).map(attempt => ({ ...attempt, attempt: fta.submitted ? Number(attempt.attempt ?? 1) + 1 : attempt.attempt, status: attempt.result, response: attempt.response })),
  ])
  const transportEvents = can('peppol:view') ? list(transport.events) : []
  const auditEvents = newest([...list(row.auditEvents ?? row.events), ...transportEvents]).filter((event, index, rows) =>
    rows.findIndex(item => item.name === event.name && item.at === event.at && item.reference === event.reference) === index)
  const statusFacts = [
    ['Total', formatMoney(row.gross)], ['Tax', formatMoney(row.tax)], ['Status', <TenantPill value={invoiceStatus(row)} />],
    ['FTA Status', canSeeFta ? <TenantPill value={row.reporting} /> : dash], ['Peppol Status', <TenantPill value={transportStatus(row)} />],
  ]
  const tenantName = row.tenantId && can('tenants:view') ? <Link to={tenantInvoicePath(row.tenantId)}>{row.tenant ?? tenant?.name ?? 'Tenant'}</Link> : row.tenant
  const identifierFacts = [['Invoice UUID', row.uuid], ['Peppol Message ID', row.peppolMessageId ?? transport.messageId ?? row.messageId], ['FTA/TDD Reference', canSeeFta ? fta.id ?? row.reportingEvidence?.reference : undefined]]
  const json = {
    invoiceNumber: row.number, invoiceUuid: row.uuid, tenant: row.tenant, direction: row.direction,
    issueDate: row.issued, dueDate: row.due, documentType, currency: row.currency, subtotal: row.net, tax: row.tax, total: row.gross,
    invoiceStatus: invoiceStatus(row), peppolStatus: transportStatus(row),
    ...(canSeeFta ? { ftaStatus: row.reporting, tddReference: fta.id } : {}),
  }
  const exportAudit = () => downloadEvidence((row.number ?? row.id) + '-audit.csv', 'text/csv;charset=utf-8', encodeCsv([
    ['Timestamp', 'Actor', 'Event', 'Details'],
    ...auditEvents.map(event => [event.at, event.actor, event.name ?? event.action, [event.result, event.safeDetails, event.reference].filter(Boolean).join(' · ')]),
  ]))
  async function validate() {
    setChecking(true)
    setValidationMessage('')
    try {
      const response = await fetch('/api/invoice-demo-validation?' + new URLSearchParams({ invoice: row.id }))
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The PINT-AE validator is unavailable on this deployment.')
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'XML validation failed.')
      setValidation(result)
      setValidationMessage(result.passed ? 'PINT-AE 1.0.5 Schematron validation passed.' : 'PINT-AE 1.0.5 validation completed with rule failures.')
    } catch (problem) { setValidationMessage(problem.message) }
    finally { setChecking(false) }
  }
  function open(next) { setFailure(''); setDialog(next) }
  const evidenceAction = (title, entry, facts) => <button type="button" className="tenant-row-action" aria-label={'View ' + title.toLowerCase()} onClick={() => open({ title, facts: facts(entry) })}><Eye size={15} aria-hidden="true" /></button>

  return <div className="tenants-view tenant-directory super-tenants invoice-evidence invoice-redesign tenant-detail-design">
    <Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to invoices</Link>
    <header className="invoice-record-heading">
      <div><div className="invoice-title-line"><h1>{row.number ?? 'Invoice details'}</h1><TenantPill value={invoiceStatus(row)} />{canSeeFta && <TenantPill value={row.reporting} />}</div>
        {tenantName && <div className="tenant-muted">{tenantName}</div>}</div>
      <div className="tenant-actions">
        {can('invoices:export') && <button type="button" className="tenant-secondary" onClick={() => open('json')}>View JSON</button>}
        {can('audit:view') && can('invoices:export') && <button type="button" className="tenant-secondary" disabled={!auditEvents.length} onClick={exportAudit}>Export Audit Trail CSV</button>}
        {retryAllowed && <button type="button" className="tenant-primary" onClick={() => open('retry')}>Retry FTA Reporting</button>}
      </div>
    </header>
    <dl className="panel invoice-summary-strip">{statusFacts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <Timeline row={row} canSeeFta={canSeeFta} />
    {row.unresolved && <p className="invoice-warning is-error"><AlertTriangle size={15} aria-hidden="true" /> Receiving entity unresolved.</p>}
    {isDraft(row) && <p className="invoice-warning"><AlertTriangle size={15} aria-hidden="true" /> Draft — not submitted. It has not been validated, sent on Peppol or reported to FTA.</p>}
    {canSeeFta && ftaIncomplete(row) && <p className="invoice-warning"><AlertTriangle size={15} aria-hidden="true" /> Invoice incomplete — FTA confirmation pending.</p>}
    {notice && <p className="tenant-muted" role="status">{notice}</p>}

    <nav className="panel tenant-detail-tabs super-tenant-tabs" aria-label="Invoice detail sections">{tabs.map(([id, label]) =>
      <Link key={id} to={tabLink(id)} state={{ listUrl: back }} replace aria-current={tab === id ? 'page' : undefined}>{label}</Link>)}</nav>
    {tab === 'overview' && <>
    <div className="invoice-section invoice-section-pair">
      <DetailCard title="Invoice Summary"><DetailFacts values={[
        ['Invoice number', row.number], ['Issue date', invoiceDate(row.issued)], ['Due date', invoiceDate(row.due)], ['Currency', row.currency],
        ['Document type', documentType], ['Supplier', seller.name], ['Buyer', buyer.name], ...identifierFacts,
      ]} /></DetailCard>
      <DetailCard title="VAT Summary"><DetailFacts values={[[ 'Subtotal', formatMoney(row.net)], ['VAT', formatMoney(row.tax)], ['Total', formatMoney(row.gross)]]} />
        <EvidenceTable label="Tax summary" rows={taxes} columns={[
          col('category', 'VAT Category'), col('rate', 'Rate', item => item.rate == null ? dash : item.rate + '%'),
          moneyCell('taxable', 'Taxable', item => formatMoney(item.taxable)), moneyCell('tax', 'Tax', item => formatMoney(item.tax)),
        ]} empty="No tax breakdown recorded." />
      </DetailCard>
    </div>
    </>}
    {tab === 'parties' && <>
    <div className="invoice-section invoice-section-pair">
      <Party title="Supplier" record={seller} preview={preview} /><Party title="Buyer" record={buyer} preview={preview} />
    </div>
    <Section title="Legal Entity & Branch"><DetailFacts values={[
      ['Legal name', row.legalEntity ?? tenant?.legalName], ['Trading name', tenant?.profile?.tradeName], ['TRN', preview ? invoiceTrn(tenant, row.issued) : mask(invoiceTrn(tenant, row.issued))],
      ['Registration number', tenant?.profile?.legalId], ['Address', address(tenant?.profile?.address)], ['Contact', tenant?.profile?.contactName],
      ['Peppol Participant ID', <CopyValue value={identity(tenant)} label="Legal entity Participant ID" />], ['Business code', tenant?.businessCode],
    ]} /><h3>Business Structure</h3><DetailFacts values={[
      ['Legal Entity', row.legalEntity ?? tenant?.legalName], ['Branch', row.branch ?? 'Head office'],
      ...(row.branch ? [['Branch address', address(tenant?.branches?.find(branch => branch.id === row.branchId)?.address ?? row.branchAddress)]] : []),
    ]} /></Section>
    </>}
    {tab === 'lines' && <>
    <Section title="Line Items & Tax"><EvidenceTable label="Invoice line items" rows={lines} empty="No line items." columns={[
      col('number', 'Line'), col('item', 'Item', item => item.name ?? item.item ?? item.description ?? dash), col('sku', 'SKU', item => item.sku ?? item.reference ?? dash),
      col('description', 'Description'), col('quantity', 'Qty', item => item.quantity ?? dash, 'invoice-quantity-cell'), col('unit', 'Unit'),
      moneyCell('unitPrice', 'Unit price', item => formatMoney(item.unitPrice)), moneyCell('discount', 'Discount', item => formatMoney(item.discount)),
      moneyCell('netAmount', 'Subtotal', item => formatMoney(item.netAmount)), moneyCell('taxRate', 'Tax rate', item => item.taxRate == null ? dash : item.taxRate + '%'),
      moneyCell('taxAmount', 'Tax amount', item => formatMoney(item.taxAmount)), moneyCell('grossAmount', 'Line total', item => formatMoney(item.grossAmount)),
    ]} /><dl className="invoice-line-totals">{[['Subtotal', row.net], ['VAT', row.tax], ['Total', row.gross]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatMoney(value)}</dd></div>)}</dl></Section>
    </>}
    {tab === 'xml' && <>
    <XmlViewer row={row} account={account} preview={preview} onValidation={validate} validating={checking} validationMessage={validationMessage} />
    </>}
    {tab === 'validation' && <>
    <Section title="Validation Results">
      {checks.length > 0 && <p className="tenant-muted">{checks.filter(check => check.result === 'Passed').length} checks passed, {checks.filter(check => check.result === 'Failed').length} failed{validation ? ' · PINT-AE 1.0.5' : ' · recorded checks'}</p>}
      <EvidenceTable label="Validation checks" rows={checks} columns={[col('name', 'Check'), col('result', 'Result', item => <TenantPill value={item.result} />), col('message', 'Message')]} empty="No validation checks recorded." />
      <h3>Full validation report</h3><EvidenceTable label="Full validation report" rows={issues} columns={[col('rule', 'Rule'), col('category', 'Category'), col('severity', 'Severity'),
        col('result', 'Result'), col('message', 'Message', item => item.message ?? item.safeDetails ?? dash), col('path', 'Path', item => item.path ?? item.field ?? dash)]} empty="No validation rule failures or warnings recorded." />
    </Section>
    </>}
    {tab === 'peppol' && <>
    <Section title="Peppol & Transport">{can('peppol:view') ? <>
      <DetailFacts values={[
        ['Peppol Participant ID', transport.sender ?? identity(seller)], ['Peppol Access Point', transport.accessPoint],
        ['Peppol Endpoint', transport.endpoint ?? transport.receiver ?? identity(buyer)], ['Document type', transport.documentTypeId ?? documentType],
        ['Process ID', transport.processId], ['Transport', transport.protocol ?? (transport.as4Status ? 'AS4' : undefined)],
        ['AS4 status', transport.as4Status], ['MDN status', transport.receiptStatus], identifierFacts[1],
      ]} /><Link className="tenant-link-button invoice-evidence-jump" to="/operations/monitoring">View AS4/MDN monitor</Link>
    </> : <p className="tenant-muted">Your role cannot view transport evidence.</p>}</Section>
    </>}
    {tab === 'fta' && <>
    <Section title="FTA Reporting">{canSeeFta ? <>
      {row.demo && row.reporting === 'Confirmed' && <p className="tenant-muted">TEST data — demo FTA confirmation.</p>}
      <DetailFacts values={[
        ['FTA status', <TenantPill value={row.reporting} />], ['FTA Reference', fta.id ?? row.reportingEvidence?.reference], ['Submitted date', invoiceDate(fta.submitted)],
        ['Response', fta.confirmation ?? row.reportingEvidence?.acknowledgement], ['Error', fta.error],
        ...(row.reporting === 'Withdrawn' ? [['Withdrawal reason', fta.withdrawalReason], ['Correction invoice', fta.correctionNumber], ['Correction document ID', fta.correctionDocumentId]] : []),
      ]} />
      <h3>FTA Reporting History</h3><EvidenceTable label="FTA reporting history" rows={attempts} empty="No reporting attempts recorded." columns={[
        col('attempt', 'Attempt'), col('at', 'Time', item => auditTime(item.at)), col('status', 'Status'),
        col('response', 'Response'), col('duration', 'Duration', item => item.durationMs == null ? item.duration ?? dash : item.durationMs + ' ms'),
      ]} />
    </> : <p className="tenant-muted">Your role cannot view FTA evidence.</p>}</Section>
    <Section title="Retry History">{can('audit:view') ? <><p className="tenant-muted">Only the latest 5 retry attempts are shown.</p>
      <EvidenceTable label="Invoice retries" rows={retryRows.slice(0, 5)} empty="No retries yet." columns={[
        col('attempt', 'Attempt'), col('at', 'Time', item => auditTime(item.at)), col('reason', 'Reason'), col('actor', 'Triggered by'),
        col('result', 'Status'), col('response', 'Response', item => item.response ?? item.safeDetails ?? dash),
        col('duration', 'Duration', item => item.durationMs == null ? dash : item.durationMs + ' ms'),
        col('actions', 'Actions', item => evidenceAction('Retry attempt', item, entry => [['Reason', entry.reason], ['Reference', entry.reference ?? entry.originalTransactionRef], ['Response', entry.response ?? entry.safeDetails]])),
      ]} />
    </> : <p className="tenant-muted">Your role cannot view retry logs.</p>}</Section>
    </>}
    {tab === 'activity' && <>
    <Section title="Integration / API Logs">{can('integrations:manage') ? <EvidenceTable label="Invoice API logs" rows={row.integrationLogs ?? row.apiLogs} empty="No API calls for this invoice yet." columns={[
      col('at', 'Timestamp', item => auditTime(item.at ?? item.requestedAt)), col('integration', 'Integration'), col('method', 'Method'), col('endpoint', 'Endpoint'),
      col('status', 'Status', item => item.status ?? item.result ?? dash), col('responseTime', 'Response time', item => item.durationMs == null ? dash : item.durationMs + ' ms'),
      col('requestId', 'Request ID', item => item.requestId ?? item.requestReference ?? dash),
      col('actions', 'Actions', item => evidenceAction('API call', item, entry => [['Request ID', entry.requestId ?? entry.requestReference], ['Correlation ID', entry.correlationId], ['Result', entry.status ?? entry.result]])),
    ]} /> : <p className="tenant-muted">Your role cannot view API logs.</p>}</Section>
    <Section title="Audit Timeline">{can('audit:view') ? <EvidenceTable label="Invoice audit timeline" rows={auditEvents} empty="No audit events recorded." columns={[
      col('at', 'Timestamp', item => auditTime(item.at)), col('actor', 'Actor'), col('event', 'Event', item => item.name ?? item.action),
      col('details', 'Details', item => [item.result, item.safeDetails, item.reference].filter(Boolean).join(' · ') || dash),
    ]} /> : <p className="tenant-muted">Your role cannot view audit events.</p>}</Section>

    </>}
    {dialog === 'json' && <UserDialog title="Invoice JSON" showClose hideCancel hideSubmit close={() => setDialog(null)}><pre className="invoice-json">{JSON.stringify(json, null, 2)}</pre></UserDialog>}
    {dialog && typeof dialog === 'object' && <UserDialog title={dialog.title} showClose hideCancel hideSubmit close={() => setDialog(null)}><DetailFacts values={dialog.facts} /></UserDialog>}
    {dialog === 'retry' && <UserDialog title="Retry FTA reporting" label="Retry reporting" showClose busy={busy} error={failure}
      close={() => setDialog(null)} submit={async event => {
        event.preventDefault()
        if (!retryAllowed || row.reporting !== 'Rejected') { setFailure('Retry is only available when FTA status is Rejected.'); return }
        const reason = text(new FormData(event.currentTarget).get('reason')).trim()
        if (!reason || busy) return
        setBusy(true)
        try { setNotice(await retry(row, reason)); setDialog(null) }
        catch (problem) { setFailure(problem.message) }
        finally { setBusy(false) }
      }}><DetailFacts values={[[ 'Invoice number', row.number], ['Invoice UUID', row.uuid], ['FTA error', fta.error]]} />
      <label>Reason<textarea name="reason" required maxLength={240} rows={3} /></label>
    </UserDialog>}
  </div>
}
