import { useSyncExternalStore } from 'react'
import { previewFixtures } from '../../app/previewMode.js'
import { userRequest } from '../users/api.js'
import { tenantIdOf } from '../tenants/tenantFlowData.js'
import { invoiceId, normalizeInvoice } from './invoiceMonitoring.js'
import { monitoringFixtures } from './invoiceMonitoringFixtures.js'
import { ftaRetryAllowed, tddEvidence } from './ftaModel.js'

const key = 'asp-invoice-monitoring-retries'
const listeners = new Set()
function readRetries() {
  try { return JSON.parse(sessionStorage.getItem(key) ?? '{}') ?? {} } catch { return {} }
}
let retries = readRetries()
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
export const useReportingRetries = () => useSyncExternalStore(subscribe, () => retries)

export function previewInvoiceRows(tenants, direction, tenantId, currentRetries) {
  const scoped = tenants.filter(tenant => !tenantId || tenantIdOf(tenant) === tenantId)
  const records = scoped.flatMap(tenant => (tenant.invoiceRecords ?? [])
    .filter(row => (!direction || row.direction === direction) && (!row.tenantId || row.tenantId === tenantIdOf(tenant)))
    .map(row => normalizeInvoice(row, row.direction, tenant)))
  const known = new Set(records.map(row => JSON.stringify([row.tenantId ?? null, invoiceId(row)])))
  if (previewFixtures) for (const source of monitoringFixtures) {
    if (direction && source.direction !== direction || tenantId && source.tenantId !== tenantId) continue
    if (source.tenantId && !scoped.some(row => tenantIdOf(row) === source.tenantId)) continue
    if (known.has(JSON.stringify([source.tenantId ?? null, invoiceId(source)]))) continue
    const event = currentRetries[source.id]
    const invoice = event ? {
      ...source, tddStatus: 'Reporting', lastAttemptedAt: event.at, rejectionRetried: true,
      retryHistory: [event], events: [...(source.events ?? []), { name: 'FTA retry recorded', at: event.at, actor: event.actor, result: event.result, safeDetails: event.safeDetails }],
    } : source
    records.push(normalizeInvoice(invoice, source.direction, scoped.find(tenant => tenantIdOf(tenant) === source.tenantId)))
  }
  return records.filter(row => invoiceId(row) && (previewFixtures || (!row.sample && !row.demo)))
}

export async function retryFtaReporting(row, reason, preview) {
  if (row.reporting !== 'Rejected') throw new Error('Retry is only available when FTA status is Rejected.')
  if (!ftaRetryAllowed(row, preview)) throw new Error('Reporting retry is unavailable for this rejection.')
  if (!preview) {
    await userRequest('fta-reporting/retry', { data: { invoiceUuid: row.uuid, rejectionId: row.rejectionId, tenantId: row.tenantId, direction: row.direction, reason } })
    return 'Reporting retry requested.'
  }
  const stored = readRetries()
  if (stored[row.id]) throw new Error('This rejection already has a retry.')
  const event = { attempt: 1, at: new Date().toISOString(), actor: 'Preview Super Admin', reason,
    originalTransactionRef: row.originalTransactionRef, safeDetails: tddEvidence(row).error, result: 'Recorded in Test preview' }
  const next = { ...stored, [row.id]: event }
  sessionStorage.setItem(key, JSON.stringify(next))
  retries = next
  listeners.forEach(listener => listener())
  return 'Retry recorded in Test preview.'
}
