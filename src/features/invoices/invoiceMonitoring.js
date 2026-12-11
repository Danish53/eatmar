import { peppolStatus, tddStatus } from './ftaModel.js'
import { invoiceTrn } from '../tenants/taxGroup.js'

export const invoiceBase = '/operations/invoices'
export const invoiceId = (row) => row.id ?? row.uuid
export const text = (value) => typeof value === 'string' || typeof value === 'number' ? String(value) : ''
export const normalized = (value) => text(value).trim().toLowerCase()
const sourceLabel = (source) => ({ Portal: 'ASP Portal', ERP: 'ERP Integration', API: 'API Integration', Peppol: 'Peppol Network' })[source] ?? source
export const mask = (value) => text(value) ? '•••• ' + text(value).slice(-4) : undefined

export function invoiceDetailsPath(row, tab) {
  const params = new URLSearchParams({ direction: row.direction })
  if (row.tenantId) params.set('tenant', row.tenantId)
  if (tab) params.set('tab', tab)
  return invoiceBase + '/' + encodeURIComponent(invoiceId(row)) + '?' + params
}

export function normalizeInvoice(row, direction, tenant) {
  const supplier = row.supplier ?? row.seller ?? {}
  const tenantIdentity = row.demo && tenant ? { trn:invoiceTrn(tenant, row.issuedAt ?? row.issued ?? row.issueDate), tin:tenant.tin, participantId:tenant.participantId, taxRegistered:tenant.vatRegistered, address:tenant.profile?.address, phone:tenant.profile?.phone, email:tenant.profile?.email ?? tenant.email } : {}
  const buyer = row.buyer ?? {}
  const legalEntityId = row.legalEntityId ?? row.legalEntity?.id
  const routing = row.routingStatus ?? row.routing?.status
  const unresolved = direction === 'AP' && ['quarantined', 'ambiguous', 'unresolved', 'exception'].includes(normalized(routing))
  return {
    ...row, id: invoiceId(row), direction, number: row.number ?? row.invoiceNumber,
    tenantId: row.tenantId ?? (tenant?.uuid ?? tenant?.tenantId ?? tenant?.id), tenant: row.tenantName ?? row.tenant ?? tenant?.name,
    parentId: row.parentId ?? tenant?.parentId, entityType: row.entityType ?? row.legalEntity?.type ?? tenant?.type,
    legalEntityId: unresolved ? undefined : legalEntityId, legalEntity: unresolved ? undefined : row.legalEntityName ?? row.legalEntity?.name ?? (legalEntityId && tenant?.legalEntityId === legalEntityId ? tenant.legalName ?? tenant.name : undefined),
    parentName: row.parentName ?? row.parentCompanyName, branch: unresolved ? undefined : row.branchName ?? row.branch ?? tenant?.branches?.find(branch=>branch.id===row.branchId)?.name, branchId: unresolved ? undefined : row.branchId,
    supplier: { ...supplier, ...(direction === 'AR' ? tenantIdentity : {}), name: row.supplierName ?? row.sellerName ?? supplier.name },
    buyer: { ...buyer, ...(direction === 'AP' ? tenantIdentity : {}), name: row.buyerName ?? buyer.name },
    transport: row.transport && { ...row.transport, sender: direction === 'AR' ? tenantIdentity.participantId ?? row.transport.sender : row.transport.sender,
      receiver: direction === 'AP' ? tenantIdentity.participantId ?? row.transport.receiver : row.transport.receiver },
    source: sourceLabel(row.source), originalSource: row.source,
    issued: row.issuedAt ?? row.issued ?? row.issueDate, due: row.dueDate ?? row.dueAt,
    invoiceType: row.invoiceType ?? row.documentType ?? row.document,
    net: row.netAmount ?? row.netTotal, tax: row.taxAmount ?? row.taxTotal ?? row.tax, gross: row.grossAmount ?? row.total ?? row.amount,
    business: row.businessStatus ?? row.processingStatus, validation: row.validationStatus ?? row.validation?.status, validationEvidence: row.validationEvidence ?? row.validation,
    exchange: peppolStatus(row.exchangeStatus ?? row.deliveryStatus ?? row.delivery ?? row.exchange),
    receipt: direction === 'AP' ? row.receiptStatus : undefined, erp: row.erpDeliveryStatus, tenantDelivery: row.tenantDeliveryStatus ?? row.erpDeliveryStatus,
    reporting: tddStatus(row), reportingEvidence: row.reportingEvidence ?? row.reporting, routing, routingEvidence: row.routing, unresolved,
  }
}
export const ftaIncomplete = row => row.exchange === 'Delivered' && row.reporting !== 'Confirmed'
export const canInspect = (account, preview, permission) => preview || Boolean(account?.permissions?.includes(permission))
export const list = (value) => Array.isArray(value) ? value.filter((row) => row && typeof row === 'object') : []
export const datePart = (value) => text(value).slice(0,10)

// A draft is saved on the ASP but not yet submitted: no validation, delivery or FTA reporting has happened.
export const isDraft = row => normalized(row.business ?? row.businessStatus ?? row.status) === 'draft'

export function invoiceOutcome(row) {
  if (isDraft(row)) return 'Draft'
  if (row.exchange === 'Failed' || normalized(row.business) === 'rejected' || normalized(row.validation) === 'failed' || ['Rejected','Withdrawn'].includes(row.reporting)) return 'Failed / rejected'
  if (row.reporting === 'Confirmed') return 'FTA confirmed'
  return row.exchange === 'Delivered' ? 'Delivered' : 'Pending'
}


