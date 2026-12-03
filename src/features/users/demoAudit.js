import { readSupportPreview } from '../supportTickets.js'
import { normalizeAudit, auditDay } from './auditModel.js'

const day = 86_400_000
const exportKey = 'asp-demo-audit-exports'
export function recordDemoChange(event, source, tenantName) {
  const row = normalizeAudit(event,source,tenantName)
  if (row) sessionStorage.setItem(exportKey,JSON.stringify([row,...readExports()]))
}
export function readDemoChanges() { return readExports() }
function readExports() {
  try { return JSON.parse(sessionStorage.getItem(exportKey) ?? '[]') } catch { return [] }
}
export function recordDemoAuditExport(params,total) {
  const event = normalizeAudit({ id:crypto.randomUUID(), at:new Date().toISOString(), actor:'Preview Super Admin', actorEmail:'superadmin@example.test',
    action:'Audit logs exported', after:{rows:total, filters:Object.fromEntries(params)} },'User')
  sessionStorage.setItem(exportKey,JSON.stringify([event,...readExports()]))
}
export function demoAuditRows(tenants,invoices) {
  const tenantRows = tenants.flatMap(tenant => (tenant.audit ?? []).map(event => normalizeAudit({...event,tenantId:tenant.id},'Tenant',tenant.name)))
  const invoiceRows = invoices.flatMap(row => (row.auditEvents ?? row.events ?? []).map((event,index) => {
    const action = ({ 'Invoice created':'Invoice submitted','Invoice received':'Invoice received','Validation completed':'Invoice validated','Peppol delivery recorded':'Invoice delivered','FTA reporting rejected':'FTA reporting failed','FTA retry recorded':'Invoice retry' })[event.name]
    if (!action) return null
    return normalizeAudit({
      ...event, id:event.id ?? row.id + '-' + index, tenantId:row.tenantId, action, resourceId:row.id, invoiceNumber:row.number, sourceEvent:event.name,
      after:{status:event.result,invoice:row.number}, result:event.result==='Rejected' || event.result==='Failed'?'Failed':event.name==='FTA retry recorded'?'Pending':'Success',
      error:event.result==='Rejected' || event.result==='Failed'?event.safeDetails ?? row.reportingEvidence?.safeDetails:undefined,
    },'Invoice',row.tenant)
  }))
  return [...tenantRows,...invoiceRows,...readExports(),...readSupportPreview().history].filter(Boolean).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
}

export function demoAuditDirectory(rows,params) {
  const today = auditDay(Date.now())
  const midnight = Date.parse(today+'T00:00:00+04:00')
  const range = params.get('range') || 'all'
  const from = range==='all' ? '' : range==='custom' ? params.get('from') : auditDay(midnight-(Number(range)-1)*day)
  const to = range==='custom' ? params.get('to') : today
  const term = (params.get('q') ?? '').trim().toLowerCase()
  const filtered = rows.filter(row => {
    const date = auditDay(Date.parse(row.at))
    return (!params.get('event') || row.id === params.get('event')) && date>=from && date<=to && ['action','category','result','tenant'].every(key=>!params.get(key) || row[key==='tenant'?'tenantId':key]===params.get(key)) &&
      (!term || [row.actor,row.actorEmail,row.tenant,row.action,row.invoiceNumber].some(value=>value?.toLowerCase().includes(term)))
  })
  const pages = Math.max(1,Math.ceil(filtered.length/20))
  const page = Math.max(1,Math.min(pages,Math.floor(Number(params.get('page'))) || 1))
  return {rows:filtered.slice((page-1)*20,page*20),filtered,total:filtered.length,pages,page,canExport:true,
    actions:[...new Set(rows.map(row=>row.action))].sort(),tenants:[...new Map(rows.filter(row=>row.tenantId).map(row=>[row.tenantId,row.tenant]))],
    metrics:[filtered.length,filtered.filter(row=>row.result==='Failed').length,filtered.filter(row=>row.category==='Tenant').length,filtered.filter(row=>['User','Role'].includes(row.category)).length]}
}
