import { auditRequest, bindAuditActor, bindAuditTenant, listSecurityEvents } from './securityAudit.mjs'
import { requirePermission, userManagementActor } from './roles.mjs'
import { platformSettings } from './platformSettings.mjs'
import { randomUUID } from 'node:crypto'
import { acceptInvitation, accountSummary, auditDirectory, authenticate, beginInvitation, changeUser, inviteUser, listRoleProfiles, listUserDirectory, listUsers, managePlatformSettings, manageRole, previewSession, refreshMfa, requireRecentMfa, resendUserInvitation, revokeUserInvitation, revokeSession, signInUser, tenantAuditRows, userDetails, userHistory, userOverview } from './userStore.mjs'

export const serverInstance = randomUUID()

async function read(request, limit = 16000) {
  let body = ''
  for await (const chunk of request) {
    body += chunk
    if (body.length > limit) throw new Error('Request is too large.')
  }
  const value = JSON.parse(body)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid request.')
  return value
}

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(data))
}

async function handle(request, response, next, allowPreview) {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost')
  if (!pathname.startsWith('/api/user-management/')) return next()
  const route = pathname.slice('/api/user-management/'.length)
  const post = request.method === 'POST'
  const get = request.method === 'GET'
  const eventName = ['sign-in', 'sign-out', 'invitation/setup', 'invitation/accept', 'preview-session', 'audit', 'security-events'].includes(route)
    ? route : route.startsWith('roles') ? 'roles' : route.startsWith('users') ? 'users' : 'account'
  return auditRequest(request, response, 'identity', eventName, async () => {
    try {
      if (post && route === 'preview-session') {
        const host = new URL('http://' + request.headers.host).hostname
        if (!allowPreview || request.headers.forwarded || request.headers['x-forwarded-for'] || !['localhost', '127.0.0.1', '[::1]'].includes(host) || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) ||
            (request.headers.origin && new URL(request.headers.origin).host !== request.headers.host)) {
          return send(response, 403, { error: 'Preview sign-in is available on localhost.' })
        }
        return send(response, 200, { ...previewSession(request.headers['user-agent']), serverInstance })
      }
      if (post && route === 'invitation/setup') return send(response, 200, beginInvitation((await read(request)).token))
      if (post && route === 'invitation/accept') {
        const session = await acceptInvitation(await read(request), request.headers['user-agent'])
        bindAuditActor(session.account)
        return send(response, 200, session)
      }
      if (post && route === 'sign-in') {
        const session = await signInUser(await read(request), request.headers['user-agent'])
        bindAuditActor(session.account)
        return send(response, 200, session)
      }

      const token = request.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]
      if (post && route === 'sign-out') {
        bindAuditActor(authenticate(token, { touch: false }))
        revokeSession(token)
        return send(response, 200, { success: true })
      }
      let actor = authenticate(token, { touch: route !== 'session' })
      if (!actor) return send(response, 401, { error: 'Your session ended. Sign in again.', serverInstance })
      bindAuditActor(actor)
      const tenantId = searchParams.get('tenant') || null
      bindAuditTenant(tenantId)
      if (post && route === 'step-up') return send(response, 200, await refreshMfa(token, actor, await read(request)))
    if (get && route === 'session') return send(response, 200, accountSummary(actor))
      if (get && route === 'platform-settings/policy') {
        const { platform, security, billing, invoicing } = platformSettings()
        const { name } = platform
        const { inviteHours } = security
        const { usageAllowance, usageReset, graceDays } = billing
        return send(response, 200, { platform: { name }, security: { inviteHours }, billing: { usageAllowance, usageReset, graceDays }, invoicing: { highPriorityHours: invoicing.highPriorityHours } })
      }
      if (get && route === 'platform-settings') return send(response, 200, managePlatformSettings(actor))
      if (post && route === 'platform-settings') {
        const { section, values } = await read(request)
        requirePermission(actor, null, 'platform:configure')
        requireRecentMfa(token, actor)
        return send(response, 200, managePlatformSettings(actor, section, values))
      }
      if (get && route === 'overview') return send(response, 200, userOverview(actor))
      if (get && route === 'security-events') {
        requirePermission(actor, null, 'security:view')
        return send(response, 200, listSecurityEvents(searchParams))
      }
      if (get && route === 'directory') return send(response, 200, listUserDirectory(actor, searchParams))
      if (tenantId && searchParams.get('admin') === '1' && /^(users|roles|audit)(\/|$)/.test(route)) actor = userManagementActor(actor, tenantId)
      function writeReason(data) {
        if (data.reason != null && (typeof data.reason !== 'string' || data.reason.length > 500)) throw new Error('Enter a reason of up to 500 characters.')
        if (tenantId && !actor.tenantId && searchParams.get('admin') === '1' &&
          (typeof data.reason !== 'string' || !data.reason.trim() || data.reason.length > 500)) {
          throw new Error('Enter a reason for this cross-tenant user administration action.')
        }
      }
      if (get && route === 'audit-logs/tenant') return send(response, 200, tenantAuditRows(actor, tenantId))
      if (get && route === 'audit-logs') return send(response, 200, auditDirectory(actor, searchParams))
      if (post && route === 'audit-logs/export') {
        const data = await read(request)
        requireRecentMfa(token, actor)
        const keys = ['category', 'action', 'tenant', 'result', 'range', 'from', 'to', 'q']
        const filters = new URLSearchParams(keys.filter(key => typeof data[key] === 'string').map(key => [key, data[key]]))
        return send(response, 200, auditDirectory(actor, filters, true))
      }
      if (get && route === 'audit') return send(response, 200, userHistory(actor, tenantId, searchParams.get('user')))
      if (get && route === 'roles') return send(response, 200, listRoleProfiles(actor, tenantId))
      const roleRoute = route.match(/^roles(?:\/([^/]+))?$/i)
      if (post && roleRoute) {
        const data = await read(request)
        if (!authenticate(token)) return send(response, 401, { error: 'Your session ended. Sign in again.', serverInstance })
        writeReason(data)
        const id = roleRoute[1] ? decodeURIComponent(roleRoute[1]) : null
        requireRecentMfa(token, actor)
        return send(response, 200, manageRole(actor, tenantId, id, data))
      }
      if (get && route === 'users') return send(response, 200, listUsers(actor, tenantId, searchParams))
      if (post && route === 'users') {
        const data = await read(request, 100000)
        if (!authenticate(token)) return send(response, 401, { error: 'Your session ended. Sign in again.', serverInstance })
        requireRecentMfa(token, actor)
        return send(response, 201, await inviteUser(actor, tenantId, data))
      }
      const match = route.match(/^users\/([a-z0-9-]+)$/i)
      if (get && match) return send(response, 200, userDetails(actor, tenantId, match[1], searchParams.get('sessions') === '1'))
      if (post && match) {
        const data = await read(request, 100000)
        writeReason(data)
        if (!authenticate(token)) return send(response, 401, { error: 'Your session ended. Sign in again.', serverInstance })
        requireRecentMfa(token, actor)
        if (data.action === 'revoke-invitation') return send(response, 200, revokeUserInvitation(actor, tenantId, match[1], data.reason))
        if (data.action === 'resend-invitation') return send(response, 200, await resendUserInvitation(actor, tenantId, match[1], data.reason))
        return send(response, 200, changeUser(actor, tenantId, match[1], data))
      }
      return send(response, 404, { error: 'Operation not found.' })
    } catch (error) {
      return send(response, error.status ?? 400, { error: error.message, code: error.code, existingUser: error.existingUser })
    }
  })
}

export default function userApi() {
  return {
    name: 'user-management-api',
    configureServer(server) { server.middlewares.use((request, response, next) => handle(request, response, next, true)) },
    configurePreviewServer(server) { server.middlewares.use((request, response, next) => handle(request, response, next, process.env.ASP_ENABLE_LOCAL_PREVIEW === '1')) },
  }
}






