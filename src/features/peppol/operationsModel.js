import { invoiceDetailsPath } from '../invoices/invoiceMonitoring.js'
import { monitoringFixtures } from '../invoices/invoiceMonitoringFixtures.js'
import { demoAccessPoints, demoCatalogue, demoCertificates, demoFailures, demoLookups } from './operationsFixtures.js'

export const peppolPath = (module, environment, id) => '/operations/' + module + (id ? '/' + encodeURIComponent(id) : '') + '?environment=' + environment
export const messageKey = (tenantId, invoiceId, transportId) => JSON.stringify([tenantId ?? null,invoiceId,transportId])
export const peppolModules = [
  ['peppol-operations','Operations Overview','peppol:view'],
  ['smp-lookups','SMP Lookup Monitor','smp:view'],
  ['peppol-catalogue','Document & Process Catalogue','smp:view'],
  ['access-points','Access Point Monitoring','peppol:view'],
  ['as4-messages','AS4 / MDN Message Monitor','peppol:view'],
  ['certificates','Certificate Inventory','peppol:view'],
  ['routing-failures','Routing Failures & Retry Queue','peppol:view'],
]
const environments = ['Sandbox','Production']
const scopeOf = (tenant, environment) => ({
  environment, tenant:tenant.name, tenantId:tenant.id, entity:tenant.legalName ?? tenant.name,
  legalEntityId:tenant.legalEntityId,parentId:tenant.parentId,
})
const participantRecord = (tenant,environment) => {
  const record = tenant.phase4?.participants?.[environment]
  if (!record?.identifier) return null
  return { ...scopeOf(tenant,environment), id:tenant.id, participant:record.identifier, scheme:record.scheme, accessPoint:record.accessPoint, activation:record.activation,
    certificate:record.certificate, expiry:record.certificateExpiry, certificateStatus:record.certificateStatus, checked:record.lastChecked }
}
function messageRecord(invoice, tenant, isDemo = false) {
  const transport = invoice.transport
  if (!transport?.id || !environments.includes(transport.environment)) return null
  const scope = tenant ? scopeOf(tenant,transport.environment) : { environment:transport.environment }
  return { ...scope,id:messageKey(invoice.tenantId ?? tenant?.id,invoice.id ?? invoice.uuid,transport.id),
    transport:transport.id,message:invoice.peppolMessageId ?? invoice.messageId ?? transport.messageId,correlation:transport.correlationId ?? invoice.originalTransactionRef,
    sender:transport.sender,receiver:transport.receiver,documentId:transport.documentTypeId,processId:transport.processId,accessPoint:transport.accessPoint,
    as4:transport.as4Status ?? 'Unknown',mdn:transport.receiptStatus ?? 'Unknown',at:transport.submittedAt,receiptAt:transport.receiptAt,error:transport.errorCategory,
    safeDetails:transport.safeDetails,endpoint:transport.endpoint,request:transport.requestReference,response:transport.responseStatus,evidence:transport.evidence,
    mdnReference:transport.mdnReference,created:transport.createdAt,scheme:transport.scheme,
    invoice:invoice.id ?? invoice.uuid,invoiceUrl:invoiceDetailsPath({ id:invoice.id ?? invoice.uuid,direction:invoice.direction,tenantId:invoice.tenantId ?? tenant?.id },'transport'),
    direction:invoice.direction,events:Array.isArray(transport.events) ? transport.events : [],demo:isDemo,
  }
}
export function getOperationsData(tenants,environment,demo) {
  const participants = tenants.map(tenant=>participantRecord(tenant,environment)).filter(Boolean)
  const sample = demo && environment==='Sandbox'
  const lookups = sample ? demoLookups : []
  const catalogue = sample ? demoCatalogue : []
  const failures = sample ? demoFailures : []
  const messages = tenants.flatMap(tenant=>(tenant.invoiceRecords ?? [])
    .filter(invoice=>(!invoice.tenantId || invoice.tenantId===tenant.id) && ['AR','AP'].includes(invoice.direction) && (invoice.id || invoice.uuid))
    .map(invoice=>messageRecord(invoice,tenant)).filter(row=>row?.environment===environment))
  if(sample) for(const invoice of monitoringFixtures) {
    const record = messageRecord(invoice,tenants.find(tenant=>tenant.id===invoice.tenantId),true)
    if(record?.environment===environment) messages.push(record)
  }
  const accessPoints = [...new Map([
    ...(sample ? demoAccessPoints.map(row=>[row.name,row]) : []),
    ...participants.filter(row=>row.accessPoint).map(row=>[row.accessPoint,{id:row.accessPoint,name:row.accessPoint,environment,status:'Not Checked'}]),
  ]).values()]
  const certificates = [
    ...(sample ? demoCertificates : []),
    ...participants.filter(row=>row.certificate).map(row=>({id:JSON.stringify([row.id,row.certificate]),reference:row.certificate,participant:row.participant,tenantId:row.tenantId,
      entity:row.entity,tenant:row.tenant,accessPoint:row.accessPoint,environment,status:row.certificateStatus ?? 'Unknown',expiry:row.expiry,checked:row.checked})),
  ]
  return {participants,lookups,catalogue,accessPoints,messages,certificates,failures}
}
export function daysUntilExpiry(expiry, now=Date.now()) {
  const deadline = Date.parse(/^\d{4}-\d\d-\d\d$/.test(expiry) ? expiry+'T23:59:59+04:00' : expiry)
  return Number.isFinite(deadline) ? Math.ceil((deadline-now)/86400000) : undefined
}
export function expiryStatus(record, now=Date.now()) {
  if(['Invalid','Revoked'].includes(record.status)) return record.status
  const days = daysUntilExpiry(record.expiry,now)
  if(days!==undefined && days<=0) return 'Expired'
  return record.status==='Valid' && days!==undefined && days<=30 ? 'Expiring Soon' : record.status
}
export const retryKey = (row) => JSON.stringify([row.environment,row.tenantId ?? null,row.transaction])
export const mayRetry = (row,events,authorized) => Boolean(authorized && row.demo && row.environment==='Sandbox' && row.eligible && row.transaction && row.transport && !events[retryKey(row)])
export const permissions = (account,preview,permission) => preview || account?.permissions?.includes(permission) === true
