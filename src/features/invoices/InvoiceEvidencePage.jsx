import { previewFixtures } from '../../app/previewMode.js'
import { useState } from 'react'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { PageHeader, PageState } from '../../components/FoundationUI.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import AuditTable from '../users/AuditTable.jsx'
import { demoAuditRows } from '../users/demoAudit.js'
import FtaReportingDetails from './FtaReportingDetails.jsx'
import { ftaRetryAllowed } from './ftaModel.js'
import { canInspect, datePart, ftaIncomplete, labels, list, mask, normalized, text } from './invoiceMonitoring.js'
import { invoiceTrackingHistory, invoiceTrackingStages } from './invoiceTracking.js'

const tabs = [
  ['summary','Summary'], ['parties','Supplier / Buyer'], ['entity','Legal Entity & Branch'], ['lines','Line Items & Tax'],
  ['xml','Original XML'], ['validation','Validation Results'], ['transport','Peppol & Transport'], ['fta','FTA Reporting'],
  ['logs','Integration / API Logs'], ['retries','Retry History'], ['audit','Audit Timeline'],
]
const field = (record, definitions) => definitions.map(([key,label]) => [label,text(record?.[key])])
function Facts({ items }) {
  return <dl className="tenant-facts invoice-evidence-facts">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value === '' || value == null ? 'Unavailable' : value}</dd></div>)}</dl>
}
export function StatusBadge({ value }) {
  const positive = ['delivered','received','confirmed','acknowledged','passed'].includes(normalized(value))
  const negative = ['failed','rejected','quarantined','ambiguous','unresolved','exception'].includes(normalized(value))
  const pending = ['pending','submitted','queued','retry pending','processing','needs review'].includes(normalized(value))
  return <span className={'invoice-badge is-' + (negative ? 'negative' : positive ? 'positive' : pending ? 'pending' : 'neutral')}>{text(value) || 'Unavailable'}</span>
}
export function InvoiceAttention({ row }) {
  if (row.unresolved) return <p className="invoice-warning is-error"><AlertTriangle size={15} aria-hidden="true" /> Receiving entity unresolved. Review the routing exception.</p>
  if (ftaIncomplete(row)) return <p className="invoice-warning"><AlertTriangle size={15} aria-hidden="true" /> Invoice incomplete — FTA reporting pending</p>
  return null
}
function EvidenceTable({ records, columns, label, empty }) {
  return <DataTable label={label} className="tenant-table invoice-evidence-table" emptyMessage={empty}
    rows={list(records).map((row,index)=>({ ...row,id:row.id ?? index }))}
    columns={columns.map(([id, label, render])=>({ id,label,render:render ?? ((row)=>text(row[id]) || '—') }))} />
}
const lineColumns = [['number','Line'], ['description','Description'], ['reference','Item reference'], ['quantity','Quantity'], ['unit','Unit'], ['unitPrice','Unit price'], ['discount','Discount'], ['taxCategory','Tax category'], ['taxRate','Tax rate (%)'], ['taxAmount','Tax'], ['netAmount','Net'], ['grossAmount','Gross']]
const eventColumns = [['name','Event'],['at','Date and time'],['actor','Actor / System'],['result','Result'],['reference','Reference'],['safeDetails','Details']]
const retryColumns = [['attempt','Attempt'],['originalTransactionRef','Original transaction'],['reference','Retry reference'],['reason','Reason'],['actor','Triggered by'],['at','Date and time'],['result','Result'],['safeDetails','Error details']]

function Events({ events }) {
  const rows = list(events).slice().sort((a,b)=>(Date.parse(text(a.at)) || 0) - (Date.parse(text(b.at)) || 0))
  if (!rows.length) return <PageState message="No event evidence is available." />
  return <ol className="invoice-timeline">{rows.map((event,index)=><li key={index}>
    <span className="invoice-event-icon" aria-hidden="true">•</span><div><strong>{text(event.name) || 'Invoice event'}</strong>
      <p>{[text(event.actor),text(event.reference)].filter(Boolean).join(' · ')}</p>
      <small>{text(event.at)}</small>{event.safeDetails && <p>{text(event.safeDetails)}</p>}</div>
    <StatusBadge value={text(event.result)} />
  </li>)}</ol>
}

function InvoiceTracking({ row, account, preview }) {
  const audit = canInspect(account, preview, 'audit:view')
  const permissions = {
    audit,
    peppol: canInspect(account, preview, 'peppol:view'),
    fta: canInspect(account, preview, 'fta:view'),
  }
  const stages = invoiceTrackingStages(row, permissions)
  return <section className="invoice-tracking" aria-labelledby="invoice-events-heading">
    <header className="invoice-tracking-header"><h3 id="invoice-events-heading">Invoice events</h3></header>
    <ol className="invoice-timeline invoice-tracking-stages" aria-label="Invoice status by stage">
      {stages.map(({ label, status, at, reference }, index) => <li key={label}>
        <span className="invoice-event-icon" aria-hidden="true">{index + 1}</span>
        <div>
          <strong>{label}</strong>
          {(at || reference) && <p className="invoice-tracking-evidence">
            {at && <time dateTime={at}>{at.replace(/^(\d{4}-\d{2}-\d{2})T/, '$1 ')}</time>}
            {reference && <span>Ref. {reference}</span>}
          </p>}
        </div>
        <StatusBadge value={status || 'Not recorded'} />
      </li>)}
    </ol>
    {audit && <details className="invoice-tracking-history">
      <summary>Recorded event history</summary>
      <Events events={invoiceTrackingHistory(row, permissions)} />
    </details>}
  </section>
}

function XmlViewer({ row, preview, account }) {
  const [message,setMessage] = useState('')
  const document = row.originalXml
  const canRead = row.demo ? preview : row.capabilities?.viewOriginal === true && canInspect(account,false,'invoices:export')
  const canExport = row.demo ? preview : row.capabilities?.downloadOriginal === true && canInspect(account,false,'invoices:export')
  const xml = canRead ? text(document?.content) : ''
  async function copy() {
    try { await navigator.clipboard.writeText(xml);setMessage('XML copied.') }
    catch { setMessage('Clipboard access is unavailable.') }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([xml],{type:'application/xml'}))
    const anchor = window.document.createElement('a')
    anchor.href = url
    anchor.download = text(row.number ?? row.id).replace(/[^\w.-]/g,'_') + (row.demo ? '-demo.xml' : '.xml')
    anchor.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <>
    {row.demo && <p className="status-warning">TEST / DEMO XML — never send to Peppol or FTA.</p>}
    {row.demo && !xml && <p className="tenant-muted">A complete PINT-AE 1.0.5 XML file with validation evidence is unavailable for this demo record.</p>}
    <Facts items={[['Availability',xml ? row.demo ? 'Demo XML available' : 'Available' : document && !canRead ? 'Access restricted' : 'Unavailable'],...(canRead ? field(document,[['reference','Document reference'],['checksum','Checksum'],['storedAt','Stored timestamp']]) : [])]} />
    {xml && <><pre className="invoice-xml" tabIndex={0} aria-label="Read-only invoice XML">{xml}</pre>
      {canExport && <div className="tenant-actions"><button type="button" className="tenant-secondary" onClick={copy}>Copy XML</button><button type="button" className="tenant-secondary" onClick={download}>Download {row.demo ? 'demo XML' : 'original XML'}</button></div>}</>}
    {message && <p role="status">{message}</p>}
  </>
}

function Logs({ row }) {
  const [search,setSearch] = useState('')
  const columns = [['integration','Source integration'],['requestReference','Request reference'],['correlationId','Correlation ID'],['idempotencyKey','Idempotency key',row=>mask(row.idempotencyKey) ?? '—'],['requestedAt','Request timestamp'],['respondedAt','Response timestamp'],['result','Result'],['errorCategory','Error category'],['safeDetails','Safe error details']]
  const matches = list(row.integrationLogs).filter(log=>columns.filter(([id])=>id!=='idempotencyKey').some(([id])=>text(log[id]).toLowerCase().includes(search.trim().toLowerCase())))
  return <><Facts items={[[ 'Original source',row.originalSource],['Original transaction',row.originalTransactionRef]]} />
    <label className="invoice-log-search">Find log entries<input type="search" value={search} onChange={event=>setSearch(event.target.value)} /></label>
    <EvidenceTable records={matches} columns={columns} label="Integration logs" empty={search ? 'No logs match your search.' : 'No integration logs are available.'} />
  </>
}

const detailPermissions = { transport:'peppol:view', fta:'fta:view', logs:'integrations:manage', retries:'audit:view', audit:'audit:view' }

export default function InvoiceEvidencePage({ row, back, params, setParams, account, preview, retry }) {
  const { state } = useLocation()
  const [confirm,setConfirm] = useState(false)
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const [failure,setFailure] = useState('')
  const retryAllowed = canInspect(account,preview,'fta:retry') && ftaRetryAllowed(row,preview)
  const tab = tabs.some(([id])=>id===params.get('tab')) ? params.get('tab') : 'summary'
  const sent = row.direction==='AR'
  const available = !detailPermissions[tab] || canInspect(account,preview,detailPermissions[tab])
  const statuses = ['business','validation',...(sent ? [] : ['receipt']), 'exchange','reporting',...(sent && !row.erp ? [] : ['erp']), ...(row.routing ? ['routing'] : [])]
  const statusFacts = statuses.map((key)=>[labels[key],<StatusBadge value={text(row[key])} />])
  const totals = [['Currency',row.currency],['Net amount',row.net],['Discount',row.discountAmount],['Tax amount',row.tax],['Gross amount',row.gross]]
  function changeTab(next) {
    const query = new URLSearchParams(params)
    if(next==='summary') query.delete('tab')
    else query.set('tab',next)
    setParams(query,{replace:true,state})
  }
  function party(title, record) {
    return <section className="panel invoice-party"><h3>{title}</h3><Facts items={[
      ...field(record,[['name','Legal name'],['legalEntityId','Legal entity reference'],['address','Address']]),
      ['TRN',row.demo ? record?.trn : mask(record?.trn)],['TIN',row.demo ? record?.tin : mask(record?.tin)],['Participant ID',record?.participantId ?? record?.participant],
      ['Tax registration',record?.taxRegistered == null ? undefined : record.taxRegistered ? 'Registered' : 'Not registered'],['Phone',record?.phone],['Email',record?.email],
    ]} /></section>
  }
  const summaryParty = (title, record) => <section className="invoice-summary-party">
    <h3>{title}</h3>
    <strong>{record?.name || 'Unavailable'}</strong>
    {record?.participantId || record?.participant ? <small>{record.participantId ?? record.participant}</small> : null}
  </section>
  function content() {
    if(!available) return <PageState type="error" message="Your current permissions do not include this evidence." />
    switch(tab) {
      case 'summary': return <>
        <div className="invoice-summary-parties">
          {summaryParty('Supplier',row.supplier)}
          {summaryParty('Buyer',row.unresolved ? undefined : row.buyer)}
        </div>
        <div className="invoice-summary-grid">
          <section className="invoice-summary-section"><h3>Transaction details</h3>
            <Facts items={[[ 'Invoice type',row.invoiceType],['Issue date',datePart(row.issued)],['Due date',datePart(row.due)],['Branch',row.branch],['Original transaction',row.originalTransactionRef]]} />
          </section>
          <section className="invoice-summary-section"><h3>Amounts</h3><Facts items={totals} /></section>
        </div>
        <InvoiceTracking row={row} account={account} preview={preview} />
      </>
      case 'parties': return <div className="invoice-parties">{party('Supplier',row.supplier)}{party('Buyer',row.buyer)}</div>
      case 'entity': return <Facts items={[[ 'Tenant',row.tenant],['Tenant ID',row.tenantId],['Parent company',row.parentName],['Parent tenant ID',row.parentId],['Legal entity',row.legalEntity],['Entity type',row.entityType],['Legal entity ID',row.legalEntityId],['Branch',row.branch],['Branch ID',row.branchId],['Routing status',<StatusBadge value={text(row.routing)} />],['Routing details',text(row.routingEvidence?.safeDetails)]]} />
      case 'lines': return <><EvidenceTable label="Invoice line items" records={row.lines ?? row.lineItems} columns={lineColumns} empty="Original line item details are unavailable." /><Facts items={totals} /></>
      case 'xml': return <XmlViewer row={row} account={account} preview={preview} />
      case 'validation': return <>
        <Facts items={[[ 'Status',<StatusBadge value={text(row.validation)} />],...field(row.validationEvidence,[['mapping','PINT AE mapping'],['schema','Schema validation'],['businessRules','Business rules'],['ruleVersion','Rule version'],['at','Validation timestamp'],['evidence','Evidence reference']])]} />
        <EvidenceTable label="Validation errors and warnings" records={row.validationEvidence?.issues ?? row.validationIssues} columns={[[ 'severity','Severity'],['rule','Rule reference'],['field','Field'],['safeDetails','Details']]} empty="No validation issue details are available." />
      </>
      case 'transport': return <>
        <Facts items={[[ 'Exchange status',<StatusBadge value={text(row.exchange)} />],...(!sent ? [['Receipt status',<StatusBadge value={text(row.receipt)} />],['ERP delivery',<StatusBadge value={text(row.erp)} />]] : []),...field(row.transport,[['sender','Sender participant ID'],['receiver','Receiver participant ID'],['documentTypeId','Document type ID'],['processId','Process ID'],['id','Transport ID'],['accessPoint','Access Point reference'],['submittedAt','Submission timestamp'],['requestReference','Request reference'],['responseStatus','Transport response status'],['as4Status','AS4 status'],['receiptStatus','MDN / receipt status'],['receiptAt','MDN timestamp'],['evidence','Delivery evidence']]),
          ['Peppol message ID',row.peppolMessageId ?? row.messageId],['ERP delivery reference',row.erpDeliveryReference]]} />
        {preview && previewFixtures && row.transport?.id && ['Production','Sandbox'].includes(row.transport.environment) && <Link className="tenant-secondary" to="/operations/monitoring">View AS4 / MDN monitor</Link>}
        {!sent && <EvidenceTable label="ERP delivery events" records={row.erpDeliveryHistory} columns={eventColumns} empty="No ERP delivery evidence is available." />}
      </>
      case 'fta': return <FtaReportingDetails row={row} />
      case 'logs': return <Logs row={row} />
      case 'retries': return <EvidenceTable label="Retry history" records={row.retryHistory} columns={retryColumns} empty="No retry attempts are recorded." />
      case 'audit': return preview ? <AuditTable label="Invoice audit" rows={demoAuditRows([], [row]).filter(event=>event.category==='Invoice')} details /> : <Events events={row.auditEvents ?? row.events} />
      default: return null
    }
  }
  return <div className="tenants-view tenant-record tenant-directory super-tenants invoice-evidence">
    <Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to {row.direction} invoices</Link>
    <section className="panel tenant-record-header invoice-evidence-header">
      <div className="tenant-record-title invoice-evidence-title">
        <PageHeader title={row.number ?? 'Invoice details'} description={(row.demo ? 'Demo · ' : '') + (sent ? 'AR · Outgoing invoice' : 'AP · Incoming invoice')} />
        <div className="invoice-detail-total"><span>Gross total</span><strong>{row.gross == null ? 'Unavailable' : [row.currency,row.gross].filter(value=>value!=null && value!=='').join(' ')}</strong></div>
      </div>
      <Facts items={[[ 'Invoice ID',row.id],['Tenant',row.tenant],['Legal entity',row.unresolved ? 'Unresolved' : row.legalEntity],['Source',row.source]]} />
      <div className="invoice-detail-statuses">{statusFacts.map(([label,value])=><span key={label}>{label} {value}</span>)}</div>
      <InvoiceAttention row={row} />
    </section>
    {notice && <p role="status" className="company-success">{notice}</p>}
    <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs super-tenant-tabs invoice-tabs" aria-label="Invoice evidence sections">{tabs.map(([id,label])=><button type="button" key={id} aria-current={tab===id?'page':undefined} onClick={()=>changeTab(id)}>{label}</button>)}</nav>
      <label className="super-tenant-mobile-tabs">Invoice evidence section<select value={tab} onChange={event=>changeTab(event.target.value)}>{tabs.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <div className="tenant-record-content invoice-evidence-content"><div className="phase-tenant-toolbar">
        <h2>{tabs.find(([id])=>id===tab)?.[1]}</h2>
        {tab==='fta' && retryAllowed && <button type="button" className="tenant-secondary" onClick={()=>{setFailure('');setConfirm(true)}}>Retry FTA reporting</button>}
      </div>{content()}</div>
    </section>
    {confirm && <UserDialog title="Retry FTA reporting" label="Retry reporting" showClose busy={busy} error={failure} close={()=>setConfirm(false)} submit={async (event)=>{
      event.preventDefault()
      const reason = text(new FormData(event.currentTarget).get('reason')).trim()
      if (!reason || !retryAllowed || busy) return
      setBusy(true)
      try { const message = await retry(row,reason);setConfirm(false);setNotice(message) }
      catch (problem) { setFailure(problem.message) }
      finally { setBusy(false) }
    }}>
      <p>Tax-data retry for {row.number} · {row.originalTransactionRef}</p>
      <label>Reason<textarea name="reason" required maxLength={240} rows={3} /></label>
    </UserDialog>}
  </div>
}
