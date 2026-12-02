import { normalizeAudit, auditDay } from './auditModel.js'

const day = 86_400_000
const exportKey = 'asp-demo-audit-exports'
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
    const action = ({ 'Invoice created':'Invoice created','Validation completed':'Invoice validated','Peppol delivery recorded':'Invoice delivered','FTA reporting rejected':'Invoice rejected','FTA retry recorded':'Invoice retry' })[event.name]
    if (!action) return null
    return normalizeAudit({
      ...event, id:event.id ?? row.id + '-' + index, tenantId:row.tenantId, action,
      after:{status:event.result,invoice:row.number}, result:event.result==='Rejected' || event.result==='Failed'?'Failed':'Success',
      error:event.result==='Rejected' || event.result==='Failed'?event.safeDetails ?? row.reportingEvidence?.safeDetails:undefined,
    },'Invoice',row.tenant)
  }))
  return [...tenantRows,...invoiceRows,...readExports()].filter(Boolean).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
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
    return date>=from && date<=to && ['action','category','result','tenant'].every(key=>!params.get(key) || row[key==='tenant'?'tenantId':key]===params.get(key)) &&
      (!term || [row.actor,row.actorEmail,row.tenant,row.action].some(value=>value?.toLowerCase().includes(term)))
  })
  const pages = Math.max(1,Math.ceil(filtered.length/20))
  const page = Math.max(1,Math.min(pages,Math.floor(Number(params.get('page'))) || 1))
  const todayRows = rows.filter(row=>auditDay(Date.parse(row.at))===today)
  const lastWeek = auditDay(midnight-((new Date(today).getUTCDay()+6)%7)*day)
  const thisWeek = rows.filter(row=>auditDay(Date.parse(row.at))>=lastWeek && auditDay(Date.parse(row.at))<=today)
  return {rows:filtered.slice((page-1)*20,page*20),filtered,total:filtered.length,pages,page,canExport:true,
    actions:[...new Set(rows.map(row=>row.action))].sort(),tenants:[...new Map(rows.filter(row=>row.tenantId).map(row=>[row.tenantId,row.tenant]))],
    metrics:[todayRows.length,todayRows.filter(row=>row.result==='Failed').length,thisWeek.filter(row=>row.category==='Tenant').length,thisWeek.filter(row=>['User','Role'].includes(row.category)).length]}
}
