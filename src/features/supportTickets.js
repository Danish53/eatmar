import { normalizeAudit } from './users/auditModel.js'

export const supportCategories = ['Invoice / Peppol delivery', 'FTA reporting', 'Onboarding / Grant', 'Billing / Plan / Quota', 'Users / Roles / Access', 'Integrations / ERP / API', 'General / Other']
export const supportPriorities = ['Low', 'Medium', 'High', 'Urgent']
export const supportStatuses = ['New', 'Open', 'In Progress', 'Waiting on Tenant', 'Resolved', 'Closed']
export const supportPath = 'support-tickets'
export const supportReadRoles = ['Super Admin', 'Support', 'Operations', 'Billing', 'Auditor']

const hour = 3_600_000
const day = 24 * hour
const dubaiOffset = 4 * hour
const dayStart = time => Math.floor((time + dubaiOffset) / day) * day - dubaiOffset
const workday = time => ![0, 6].includes(new Date(time + dubaiOffset).getUTCDay())

export function addBusinessTime(start, duration) {
  let date = dayStart(start)
  let remaining = duration
  while (remaining > 0) {
    const opening = Math.max(start, date + 9 * hour)
    const closing = date + 18 * hour
    if (workday(date) && opening < closing) {
      if (remaining <= closing - opening) return opening + remaining
      remaining -= closing - opening
    }
    date += day
    const fullWeeks = Math.max(0, Math.ceil(remaining / (45 * hour)) - 1)
    if (fullWeeks && date > start) {
      date += fullWeeks * 7 * day
      if (!Number.isFinite(new Date(date).getTime())) return NaN
      remaining -= fullWeeks * 45 * hour
    }
  }
  return start
}

function businessTimeBetween(start, end) {
  if (end <= start) return 0
  let total = 0
  for (let date = dayStart(start); date < end; date += day) {
    if (workday(date)) total += Math.max(0, Math.min(end, date + 18 * hour) - Math.max(start, date + 9 * hour))
  }
  return total
}

export function ticketSla(ticket, highHours, now) {
  const hours = { Urgent: 1, High: highHours, Medium: 8, Low: 24 }[ticket.priority]
  const start = Date.parse(ticket.createdAt)
  if (!Number.isFinite(start) || !Number.isFinite(hours) || hours <= 0) return { overdue: false }
  const response = Date.parse(ticket.firstResponseAt)
  const closed = Date.parse(ticket.closedAt)
  const paused = Date.parse(ticket.pausedAt)
  const effectiveNow = Math.min(now, ...[response, closed, paused].filter(Number.isFinite))
  const pauses = (ticket.slaPauses ?? []).reduce((sum, pause) => sum + businessTimeBetween(Date.parse(pause.start), Math.min(effectiveNow, Date.parse(pause.end))), 0)
  const due = addBusinessTime(start, hours * hour + pauses)
  if (!Number.isFinite(due)) return { overdue: false }
  const overdue = ticket.status !== 'Closed' && effectiveNow > due
  const duration = Math.ceil(Math.abs(due - effectiveNow) / 60_000)
  const human = [Math.floor(duration / 60) ? Math.floor(duration / 60) + 'h' : '', duration % 60 ? duration % 60 + 'm' : ''].filter(Boolean).join(' ') || '0m'
  const countdown = ticket.status === 'Closed' ? 'Closed' : Number.isFinite(response) ? overdue ? 'First response late' : 'First response sent'
    : Number.isFinite(paused) ? 'Paused · Waiting on tenant' : (overdue ? 'Overdue by ' : 'Due in ') + human
  return { due, overdue, countdown }
}

export function ticketActionOptions(ticket, actor) {
  const admin = actor.role === 'Super Admin'
  const support = actor.role === 'Support'
  const work = admin || support
  const next = { New: 'Open', Open: 'In Progress', 'In Progress': 'Waiting on Tenant' }[ticket.status]
  return {
    assignSelf: support && !ticket.assigneeId && ticket.status !== 'Closed',
    assign: admin && ticket.status !== 'Closed',
    priority: admin && ticket.status !== 'Closed',
    next: work ? next : undefined,
    resolve: work && ticket.status === 'Waiting on Tenant',
    close: work && ticket.status === 'Resolved',
    reopen: work && ['Resolved', 'Closed'].includes(ticket.status),
    reply: work && ticket.status !== 'Closed',
    note: work && ticket.status !== 'Closed',
  }
}

const seed = [
  { id: 'SUP-001', subject: 'DEMO-AR-001 FTA reporting rejected', tenantId: 'sample-tenant-01', category: 'FTA reporting', priority: 'High',
    createdAt: '2026-08-18T00:00:00+04:00', createdBy: { name: 'System', role: 'System' }, source: 'FTA escalation',
    invoice: { kind: 'e-invoice', id: 'sample-ar-1', uuid: '48c0dcae-d0e5-4dc1-8899-550000000001', number: 'DEMO-AR-001', direction: 'AR' },
    issue: 'Reporting incomplete. The FTA connector did not confirm this submission.' },
  { id: 'SUP-002', subject: 'Grant recorded — DEMO-GRANT-01', resolvedAt: '2026-12-04T09:00:00+04:00', tenantId: 'sample-tenant-01', category: 'Onboarding / Grant', priority: 'Medium',
    createdAt: '2026-11-20T00:00:00+04:00', issue: 'Historical issue. See the linked tenant for the current grant status.' },
  { id: 'SUP-003', subject: 'BILL-002 repriced', resolvedAt: '2026-12-04T09:15:00+04:00', tenantId: 'sample-tenant-04', category: 'Billing / Plan / Quota', priority: 'Low',
    createdAt: '2026-12-01T00:00:00+04:00', invoice: { kind: 'billing', id: 'DEMO-BILL-002', number: 'DEMO-BILL-002' },
    issue: 'Historical issue. See the linked billing invoice for the current total.' },
].map(({ issue, ...ticket }) => ({
  ...ticket, status: ticket.resolvedAt ? 'Resolved' : 'Open', assigneeId: null, createdBy: ticket.createdBy ?? { name: 'Not recorded' },
  messages: ticket.source ? [{ id: ticket.id + '-source', at: ticket.createdAt, author: ticket.createdBy, text: issue, type: 'reply' }] : [],
  context: ticket.source ? undefined : issue,
}))

const key = 'asp-demo-support-tickets'
export function readSupportPreview() {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (Array.isArray(data?.rows) && Array.isArray(data?.history)) return data
  } catch { /* Fall back to the demo records. */ }
  return { rows: seed, history: [] }
}

export function saveSupportPreview(actor, mutation, supportUsers) {
  const { rows, history } = readSupportPreview()
  const at = new Date().toISOString()
  const reason = mutation.reason?.trim()
  const text = mutation.text?.trim()
  const ticket = rows.find(row => row.id === mutation.id)
  const { action } = mutation
  let next, label, before, after
  if (action === 'create') {
    if (!['Super Admin', 'Support'].includes(actor.role) || !mutation.subject?.trim() || !mutation.tenantId || !text
      || !supportCategories.includes(mutation.category) || !supportPriorities.includes(mutation.priority)) throw new Error('Complete the ticket details.')
    const serial = Math.max(0, ...rows.map(row => Number(row.id.split('-').at(-1)) || 0)) + 1
    next = { id: 'SUP-' + String(serial).padStart(3, '0'), tenantId: mutation.tenantId, tenantName: mutation.tenantName,
      subject: mutation.subject.trim(), category: mutation.category, priority: mutation.priority, status: 'New', assigneeId: null, createdAt: at, createdBy: actor,
      messages: [{ id: crypto.randomUUID(), at, author: actor, type: 'request', text }] }
    label = 'Support ticket created'
    after = { Status: next.status }
  } else {
    if (!ticket) throw new Error('Ticket unavailable.')
    const options = ticketActionOptions(ticket, actor)
    next = { ...ticket }
    if (action === 'reply' || action === 'note') {
      if (!options[action] || !text) throw new Error('Enter a message.')
      const id = crypto.randomUUID()
      next.messages = [...ticket.messages, { id, at, author: actor, type: action, text }]
      if (action === 'reply' && !ticket.firstResponseAt) next.firstResponseAt = at
      label = action === 'note' ? 'Support internal note added' : 'Support reply sent'
      after = { Message: id }
    } else if (action === 'assign' || action === 'assignSelf') {
      if (!options[action] || (ticket.assigneeId && !reason)) throw new Error('Choose an assignee and enter a reason to reassign.')
      const assignee = action === 'assignSelf' ? actor : supportUsers.find(user => user.id === mutation.value)
      if (!assignee || assignee.id === ticket.assigneeId) throw new Error('Choose a different Support user.')
      next.assigneeId = assignee.id
      next.assigneeName = assignee.name
      label = 'Support ticket assigned'
      before = { Assignee: ticket.assigneeName ?? 'Unassigned', AssigneeId: ticket.assigneeId }
      after = { Assignee: assignee.name, AssigneeId: assignee.id }
    } else if (action === 'priority') {
      if (!options.priority || !reason || !supportPriorities.includes(mutation.value) || ticket.priority === mutation.value) throw new Error('Choose a different priority and enter a reason.')
      next.priority = mutation.value
      label = 'Support ticket priority changed'
      before = { Priority: ticket.priority }
      after = { Priority: next.priority }
    } else {
      const target = { next: options.next, resolve: options.resolve && 'Resolved', close: options.close && 'Closed', reopen: options.reopen && 'Open' }[action]
      if (!target || !reason) throw new Error('Enter a reason for a valid status change.')
      next.status = target
      if (target === 'Waiting on Tenant') next.pausedAt = at
      else if (ticket.pausedAt) {
        next.slaPauses = [...(ticket.slaPauses ?? []), { start: ticket.pausedAt, end: at }]
        next.pausedAt = null
      }
      if (target === 'Resolved') next.resolvedAt = at
      if (target === 'Closed') next.closedAt = at
      if (action === 'reopen' && ticket.closedAt) {
        next.slaPauses = [...(next.slaPauses ?? []), { start: ticket.closedAt, end: at }]
        next.closedAt = null
      }
      label = 'Support ticket status changed'
      before = { Status: ticket.status }
      after = { Status: target }
    }
  }
  const entry = normalizeAudit({ id: crypto.randomUUID(), at, actor: actor.name, actorRole: actor.role, action: label,
    resourceId: next.id, tenantId: next.tenantId, before, after, reason }, 'System', next.tenantName ?? mutation.tenantName)
  const updated = { rows: ticket ? rows.map(row => row.id === ticket.id ? next : row) : [next, ...rows], history: [entry, ...history] }
  sessionStorage.setItem(key, JSON.stringify(updated))
  return updated
}

