export const invoiceBase = '/operations/invoices'
export const invoiceId = (row) => row.id ?? row.uuid
export const text = (value) => typeof value === 'string' || typeof value === 'number' ? String(value) : ''
export const normalized = (value) => text(value).trim().toLowerCase()
export const sourceLabel = (source) => ({ Portal: 'ASP Portal', ERP: 'ERP Integration', API: 'API Integration', Peppol: 'Peppol Network' })[source] ?? source
export const mask = (value) => text(value) ? '•••• ' + text(value).slice(-4) : undefined
export const labels = { business: 'Business status', validation: 'Validation status', exchange: 'Exchange status', receipt: 'Receipt status', reporting: 'FTA reporting', erp: 'ERP delivery', routing: 'Routing status' }

export function invoiceDetailsPath(row, tab) {
  const params = new URLSearchParams({ direction: row.direction })
  if (row.tenantId) params.set('tenant', row.tenantId)
  if (tab) params.set('tab', tab)
  return invoiceBase + '/' + encodeURIComponent(invoiceId(row)) + '?' + params
}

export function normalizeInvoice(row, direction, tenant) {
  const supplier = row.supplier ?? row.seller ?? {}
  const buyer = row.buyer ?? {}
  const legalEntityId = row.legalEntityId ?? row.legalEntity?.id
  const routing = row.routingStatus ?? row.routing?.status
  const unresolved = direction === 'AP' && ['quarantined', 'ambiguous', 'unresolved', 'exception'].includes(normalized(routing))
  return {
    ...row, id: invoiceId(row), direction, number: row.number ?? row.invoiceNumber,
    tenantId: row.tenantId ?? (tenant?.uuid ?? tenant?.tenantId ?? tenant?.id), tenant: row.tenantName ?? row.tenant ?? tenant?.name,
    parentId: row.parentId ?? tenant?.parentId, entityType: row.entityType ?? row.legalEntity?.type ?? tenant?.type,
    legalEntityId: unresolved ? undefined : legalEntityId, legalEntity: unresolved ? undefined : row.legalEntityName ?? row.legalEntity?.name ?? (legalEntityId && tenant?.legalEntityId === legalEntityId ? tenant.legalName ?? tenant.name : undefined),
    parentName: row.parentName ?? row.parentCompanyName, branch: unresolved ? undefined : row.branchName ?? row.branch, branchId: unresolved ? undefined : row.branchId,
    supplier: { ...supplier, name: row.supplierName ?? row.sellerName ?? supplier.name },
    buyer: { ...buyer, name: row.buyerName ?? buyer.name },
    source: sourceLabel(row.source), originalSource: row.source,
    issued: row.issuedAt ?? row.issued ?? row.issueDate, due: row.dueDate ?? row.dueAt,
    invoiceType: row.invoiceType ?? row.documentType ?? row.document,
    net: row.netAmount ?? row.netTotal, tax: row.taxAmount ?? row.taxTotal ?? row.tax, gross: row.grossAmount ?? row.total ?? row.amount,
    business: row.businessStatus ?? row.processingStatus, validation: row.validationStatus ?? row.validation?.status, validationEvidence: row.validationEvidence ?? row.validation,
    exchange: row.exchangeStatus ?? row.deliveryStatus ?? row.delivery,
    receipt: direction === 'AP' ? row.receiptStatus : undefined, erp: row.erpDeliveryStatus, tenantDelivery: row.tenantDeliveryStatus ?? row.erpDeliveryStatus,
    reporting: row.ftaStatus ?? row.fta ?? row.reporting?.status, reportingEvidence: row.reportingEvidence ?? row.reporting, routing, routingEvidence: row.routing, unresolved,
  }
}
export const ftaIncomplete = (row) => normalized(row.exchange) === 'delivered' && !['acknowledged','reported','not required','not applicable'].includes(normalized(row.reporting))
export const canInspect = (account, preview, permission) => preview || Boolean(account?.permissions?.includes(permission))
export const canRetryPreview = (row, preview) => preview && row.demo === true && row.direction === 'AR' && !!row.originalTransactionRef && normalized(row.reporting) === 'failed' && !['failed','rejected'].includes(normalized(row.validation)) && !['failed','rejected'].includes(normalized(row.exchange))
export const list = (value) => Array.isArray(value) ? value.filter((row) => row && typeof row === 'object') : []
export const datePart = (value) => text(value).slice(0,10)

export function invoiceMetrics(rows, sent) {
  const count = (field, states) => rows.length && !rows.some(row => normalized(row[field])) ? null : rows.filter(row => states.includes(normalized(row[field]))).length
  return sent ? [
    ['Total AR invoices',rows.length], ['Submitted',count('business',['submitted'])], ['Delivered',count('exchange',['delivered'])],
    ['Rejected / failed',rows.length && !rows.some(row => normalized(row.exchange) || normalized(row.business)) ? null : rows.filter(row => ['rejected','failed'].includes(normalized(row.exchange)) || normalized(row.business)==='rejected').length],
    ['Pending exchange',count('exchange',['pending','queued','sent','processing','retry pending'])], ['FTA reporting failed',count('reporting',['failed'])],
  ] : [
    ['Total AP invoices',rows.length], ['Received',count('receipt',['received'])], ['Delivered to tenant',count('tenantDelivery',['delivered'])],
    ['Validation failed',count('validation',['failed'])], ['Pending delivery',count('tenantDelivery',['pending','queued','retry pending'])],
    ['Reporting issues',count('reporting',['failed','investigation','retry pending'])],
  ]
}
