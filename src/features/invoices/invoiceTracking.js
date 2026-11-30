import { invalidC3 } from './ftaModel.js'
import { list, normalized, text } from './invoiceMonitoring.js'

function latestEvent(events, name, status) {
  return list(events)
    .filter(event => (!name || name.test(text(event.name))) && (!status || normalized(event.result) === normalized(status)))
    .sort((a, b) => (Date.parse(text(b.at)) || 0) - (Date.parse(text(a.at)) || 0))[0]
}

function stage(label, status, evidence, event) {
  return {
    label,
    status: text(status) || text(event?.result),
    at: text(evidence?.at) || text(event?.at),
    reference: text(evidence?.reference) || text(event?.reference),
  }
}

export function invoiceTrackingHistory(row, { peppol, fta }) {
  const events = [
    ...list(row.events), ...list(row.auditEvents),
    ...(peppol ? [...list(row.transport?.events), ...list(row.erpDeliveryHistory)] : []),
    ...(fta ? list(row.reportingEvidence?.events) : []),
  ]
  const unique = new Map()
  for (const event of events) {
    const key = JSON.stringify([event.name, event.at, event.result, event.reference, event.actor, event.safeDetails])
    if (!unique.has(key)) unique.set(key, event)
  }
  return [...unique.values()]
}

export function invoiceTrackingStages(row, { audit, peppol, fta }) {
  const sent = row.direction === 'AR'
  const events = audit ? [...list(row.events), ...list(row.auditEvents)] : []
  const transport = peppol ? row.transport : undefined
  const reporting = fta && !invalidC3(row) ? row.reportingEvidence : undefined
  const transportEvents = [...list(transport?.events), ...(peppol ? events : [])]
  const reportingEvents = [...list(reporting?.events), ...(fta && !invalidC3(row) ? events : [])]

  const intake = sent
    ? stage('Invoice intake', row.business, { at: row.createdAt, reference: row.originalTransactionRef }, latestEvent(events, /^invoice (created|submitted|accepted)/i))
    : stage('Invoice receipt', row.receipt, { at: row.receivedAt, reference: row.originalTransactionRef }, latestEvent(events, /^invoice received/i))
  const validation = stage('Validation', row.validation, {
    at: row.validationEvidence?.at, reference: row.validationEvidence?.evidence,
  }, latestEvent(events, /\bvalidation\b/i, row.validation))
  const routing = stage('Legal entity routing', row.routing, row.routingEvidence, latestEvent(events, /\brouting\b/i, row.routing))

  const hasPeppol = sent || /^peppol\b/i.test(text(row.source)) || Boolean(row.transport)
  const network = hasPeppol ? [
    stage('AS4 transport', transport?.as4Status, {
      at: transport?.submittedAt, reference: transport?.requestReference ?? transport?.messageId,
    }, latestEvent(transportEvents, /^AS4\b/i, transport?.as4Status)),
    stage('MDN receipt', transport?.receiptStatus, {
      at: transport?.receiptAt, reference: transport?.mdnReference,
    }, latestEvent(transportEvents, /^MDN\b/i, transport?.receiptStatus)),
  ] : []
  if (sent || row.exchange) {
    network.push(stage(sent ? 'Invoice delivery' : 'Network exchange', row.exchange, {
      reference: transport?.evidence,
    }, latestEvent(transportEvents, /^(peppol|invoice) delivery\b/i, row.exchange)))
  }

  const submission = latestEvent(reportingEvents, /^FTA (reporting )?(submitted|submission)\b/i, 'Submitted')
  const acknowledgement = latestEvent(reportingEvents, /^FTA (reporting )?(acknowledged|rejected|reported|response)\b/i, reporting?.acknowledgement)
  const retry = audit ? latestEvent(row.retryHistory) : undefined
  const ftaStages = [
    stage('FTA submission', reporting?.submittedAt ? 'Submitted' : undefined, {
      at: reporting?.submittedAt, reference: reporting?.reference ?? (fta ? row.ftaReference : undefined),
    }, submission),
    stage('Last FTA acknowledgement', reporting?.acknowledgement, { at: reporting?.responseAt }, acknowledgement),
    ...(retry ? [stage('Latest retry', undefined, undefined, retry)] : []),
    stage('FTA reporting', row.reporting, undefined, latestEvent(reportingEvents, /^FTA (reporting|retry)\b/i, row.reporting)),
  ]

  const erp = !sent || row.erp ? [stage('ERP delivery', row.erp ?? row.tenantDelivery, {
    reference: peppol ? row.erpDeliveryReference : undefined,
  }, latestEvent(peppol ? row.erpDeliveryHistory : [], undefined, row.erp ?? row.tenantDelivery))] : []

  return sent
    ? [intake, validation, routing, ...network, ...ftaStages, ...erp]
    : [intake, ...network, routing, validation, ...erp, ...ftaStages]
}
