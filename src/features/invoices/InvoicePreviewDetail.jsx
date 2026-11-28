import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, Download, XCircle } from 'lucide-react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { awaitingReport, missingMessage, money, retryRule } from './invoicePreview.js'

export function InvoiceBadge({ value }) {
  const tone = ['Delivered', 'Reported', 'Received', 'Success'].includes(value) ? 'positive'
    : ['Failed', 'Rejected'].includes(value) ? 'negative' : ['Pending', 'Processing'].includes(value) ? 'pending' : 'neutral'
  return <span className={'invoice-badge is-' + tone}>{value}</span>
}

const messageWarning = 'Delivery is marked as successful, but the Peppol Message ID is missing.'

export function InvoiceWarning({ invoice, compact = false }) {
  const missing = missingMessage(invoice)
  if (!missing && !awaitingReport(invoice)) return null
  return <span className={'invoice-warning' + (missing ? ' is-error' : '')}><AlertTriangle size={13} aria-hidden="true" />{missing ? compact ? 'Message ID missing' : messageWarning : 'Delivered · FTA reporting incomplete'}</span>
}

function Facts({ facts }) {
  return <dl className="tenant-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value || '—'}</dd></div>)}</dl>
}

function Timeline({ events }) {
  return <ol className="invoice-timeline">{events.map(([title, timestamp, description, state]) => {
    const Icon = state === 'Success' ? CheckCircle2 : state === 'Failed' ? XCircle : Clock
    return <li key={title}><span className={'invoice-event-icon is-' + state.toLowerCase()}><Icon size={17} aria-hidden="true" /></span>
      <div><strong>{title}</strong><p>{description}</p>{timestamp && <small>{timestamp} GST (sample)</small>}</div><InvoiceBadge value={state} />
    </li>
  })}</ol>
}

function deliveryEvents(invoice) {
  const stamp = (time) => invoice.issued + ' ' + time
  if (invoice.direction === 'AP') return [
    ['Invoice received by platform', stamp('09:05'), 'Received through ' + invoice.source + '.', 'Success'],
    ['Receipt validation', invoice.state === 'Processing' ? '' : stamp('09:07'), invoice.state === 'Rejected' ? 'The document failed validation.' : invoice.state === 'Received' ? 'Receipt validation completed.' : 'Validation is in progress.', invoice.state === 'Rejected' ? 'Failed' : invoice.state === 'Received' ? 'Success' : 'Pending'],
  ]
  const rejected = invoice.state === 'Rejected'
  const sent = ['Failed', 'Delivered'].includes(invoice.state)
  return [
    ['Invoice created', stamp('09:00'), 'Invoice entered through ' + invoice.source + '.', 'Success'],
    ['Invoice validation', invoice.state === 'Pending' ? '' : stamp('09:01'), rejected ? 'The invoice failed validation.' : 'Invoice checks before network submission.', rejected ? 'Failed' : invoice.state === 'Pending' ? 'Pending' : 'Success'],
    ...(rejected ? [] : [
      ['Peppol submission', sent ? stamp('09:02') : '', sent ? 'Invoice submitted for delivery.' : 'Awaiting network submission.', sent ? 'Success' : 'Pending'],
      ['Receiver delivery', sent ? stamp('09:04') : '', invoice.state === 'Delivered' ? 'Delivery recorded by the receiver ASP.' : 'Delivery has not been confirmed.', invoice.state === 'Delivered' ? 'Success' : invoice.state === 'Failed' ? 'Failed' : 'Pending'],
    ]),
  ]
}

const escapeXml = (value) => String(value).replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character])

export function downloadInvoiceDocument(invoice, kind) {
  const xml = kind === 'xml'
  const evidence = {
    invoice: ['Document: ' + invoice.document, 'Seller: ' + invoice.seller.name, 'Buyer: ' + invoice.buyer.name, 'Total: ' + money(invoice.total), 'Tax: ' + money(invoice.tax)],
    delivery: ['Delivery / receipt: ' + invoice.state, 'Message ID: ' + (invoice.messageId || 'Unavailable')],
    peppol: ['Peppol message ID: ' + (invoice.messageId || 'Unavailable'), 'Sender: ' + invoice.seller.participant, 'Receiver: ' + invoice.buyer.participant],
    fta: ['FTA reporting: ' + invoice.fta, 'Reference: ' + (invoice.reference || 'Unavailable')],
  }
  const content = xml ? '<?xml version="1.0" encoding="UTF-8"?><PreviewInvoice><Number>' + escapeXml(invoice.number) +
    '</Number><UUID>' + escapeXml(invoice.id) + '</UUID><Type>' + escapeXml(invoice.document) + '</Type><Amount>' + invoice.total +
    '</Amount><Currency>' + escapeXml(invoice.currency) + '</Currency></PreviewInvoice>' :
    ['Sample invoice documentation', 'Invoice: ' + invoice.number, 'UUID: ' + invoice.id, ...(evidence[kind] ?? [...evidence.delivery, ...evidence.fta])].join('\n')
  const url = URL.createObjectURL(new Blob([content], { type: xml ? 'application/xml' : 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = invoice.number + '-' + kind + (xml ? '.xml' : '.txt')
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function InvoicePreviewDetail({ invoice, initialTab, close, onRetry, onMark }) {
  const [tab, setTab] = useState(initialTab ?? 'overview')
  const sent = invoice.direction === 'AR'
  const rule = retryRule(invoice)
  const tabs = [['overview', 'Overview'], ['invoice', 'Invoice Information'], ['tracking', sent ? 'Delivery Tracking' : 'Receipt Details'], ['fta', 'FTA Reporting'], ['documents', 'Evidence & Documents']]
  const download = (kind, title) => <button className="tenant-secondary" type="button" onClick={() => downloadInvoiceDocument(invoice, kind)}><Download size={14} aria-hidden="true" /> {title}</button>

  return <UserDialog className="invoice-detail-dialog" title={invoice.number} busy={false} label="Done" close={close} submit={(event) => { event.preventDefault(); close() }}>
    <div className="invoice-detail-statuses">
      <span>{sent ? 'Delivery' : 'Receipt'} <InvoiceBadge value={invoice.state} /></span>
      <span>FTA reporting <InvoiceBadge value={invoice.fta} /></span>
      {invoice.marked && <InvoiceBadge value="Marked for AP" />}
    </div>
    <InvoiceWarning invoice={invoice} />
    {sent ? <div className="tenant-actions">
      <button type="button" className="tenant-secondary" disabled={!rule.allowed} onClick={onRetry}>{rule.allowed ? 'Retry FTA Reporting' : 'Retry'}</button>
      {!rule.allowed && <span className="tenant-muted">{rule.reason}</span>}
    </div> : invoice.state === 'Received' && !invoice.marked && <div className="tenant-actions"><button type="button" className="tenant-secondary" onClick={onMark}>Mark for Accounts Payable</button></div>}
    <nav className="tenant-detail-tabs invoice-tabs" aria-label="Invoice detail sections">{tabs.map(([key, label]) => <button type="button" key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>{label}</button>)}</nav>
    {tab === 'overview' && <Facts facts={[
      ['Invoice number', invoice.number], ['Invoice UUID', invoice.id], ['Document type', invoice.document], ['Tenant', invoice.tenant],
      ['Group unit', invoice.groupUnit], ['Branch', invoice.branch], ['Location', invoice.location], [sent ? 'Buyer' : 'Supplier', invoice.partner],
      ['Invoice date', invoice.issued], ['Currency', invoice.currency], ['Total amount', money(invoice.total)], ['Source', invoice.source],
    ]} />}
    {tab === 'invoice' && <>
      <Facts facts={[
        ['Seller', invoice.seller.name], ['Seller TRN', invoice.seller.trn], ['Buyer', invoice.buyer.name], ['Buyer TRN', invoice.buyer.trn],
        ['VAT treatment (sample)', invoice.tax ? 'Standard-rated' : 'No VAT applied'], ['Tax amount', money(invoice.tax)], ['Total', money(invoice.total)], ['Payment terms', invoice.payment],
      ]} />
      <div className="table-scroll" tabIndex={0} aria-label="Invoice line items" role="region"><table className="tenant-table"><thead><tr><th>Description</th><th>Quantity</th><th>Net amount</th><th>VAT</th><th>Total</th></tr></thead>
        <tbody><tr><td>Sample supply</td><td>1</td><td>{money(invoice.amount)}</td><td>{money(invoice.tax)}</td><td>{money(invoice.total)}</td></tr></tbody>
      </table></div>
    </>}
    {tab === 'tracking' && <>
      <Facts facts={[[sent ? 'Delivery status' : 'Receipt status', <InvoiceBadge value={invoice.state} />], ['Peppol Message ID', invoice.messageId], ['Sender Participant ID', invoice.seller.participant], ['Receiver Participant ID', invoice.buyer.participant]]} />
      <Timeline events={deliveryEvents(invoice)} />
    </>}
    {tab === 'fta' && <>
      <Facts facts={[[ 'FTA reporting status', <InvoiceBadge value={invoice.fta} />], ['Reporting reference', invoice.reference], ['Submission information', invoice.queued ? 'Tax-only retry queued in preview' : invoice.fta === 'Pending' ? 'Awaiting reporting confirmation' : 'Sample tax data submission']]} />
      <Timeline events={[['FTA reporting', invoice.fta === 'Pending' ? '' : invoice.issued + ' 09:10',
        invoice.fta === 'Failed' ? 'The sample reporting service did not accept the submission.' : invoice.fta === 'Reported' ? 'Tax data reporting acknowledged in the sample.' : invoice.queued ? 'A sample retry is queued.' : 'Reporting acknowledgement is pending.',
        invoice.fta === 'Reported' ? 'Success' : invoice.fta === 'Failed' ? 'Failed' : 'Pending']]} />
    </>}
    {tab === 'documents' && <div className="tenant-actions invoice-documents">
      {download('invoice', 'Original invoice (sample)')}{download('xml', 'XML file')}{download('delivery', 'Delivery / receipt evidence')}
      {download('peppol', 'Peppol evidence')}{download('fta', 'FTA reporting evidence')}
    </div>}
  </UserDialog>
}
