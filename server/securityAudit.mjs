import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

const contexts = new AsyncLocalStorage()
const events = []

export function bindAuditActor(actor) {
  const context = contexts.getStore()
  if (context && actor) {
    context.actorId = actor.id
    context.actor = actor.name
    context.actorEmail = actor.email
    context.actorRole = actor.role
    context.tenantId = actor.tenantId
  }
}

export function auditContext() {
  return contexts.getStore() ?? {}
}

export function auditRequest(request, response, family, operation, handler) {
  const context = { requestId: randomUUID() }
  response.setHeader('X-Request-Id', context.requestId)
  response.once('finish', () => {
    const status = response.statusCode
    if (request.method !== 'POST' && status < 400 && !['audit', 'security-events'].includes(operation)) return
    events.push(Object.freeze({
      id: randomUUID(), requestId: context.requestId, actorId: context.actorId ?? null, actorRole: context.actorRole ?? null,
      tenantId: context.tenantId ?? null, resourceTenantId: context.resourceTenantId ?? null, resource: family, action: operation, at: new Date().toISOString(),
      outcome: status < 400 ? 'Success' : 'Failure', status,
    }))
  })
  return contexts.run(context, handler)
}

export function bindAuditTenant(tenantId) {
  const context = contexts.getStore()
  if (context) context.resourceTenantId = tenantId
}

export function listSecurityEvents(params) {
  const outcome = params.get('outcome')
  const action = params.get('action')
  const matches = events.filter((event) => (!outcome || event.outcome === outcome) && (!action || event.action === action))
  const pageSize = 25
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get('page'))) || 1))
  return { rows: matches.slice().reverse().slice((page - 1) * pageSize, page * pageSize), total: matches.length, page, pages }
}
