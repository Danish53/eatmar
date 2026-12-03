import { useEffect, useSyncExternalStore } from 'react'
import { useUserData } from './users/useUserData.js'

const interval = 300_000
const services = [['peppol', 'Peppol Access Point'], ['fta', 'FTA Connector'], ['platform', 'ASP Platform'], ['gateway', 'Integration Gateway']]
const listeners = new Set()
let checks = []
let timer
let checking = false
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
const checkedAt = check => check?.at ?? check?.checkedAt

export function healthStatus(check) {
  return ['Operational', 'Degraded', 'Down'].includes(check?.status) && Number.isFinite(Date.parse(checkedAt(check)))
    ? check.status : 'Unavailable'
}

async function checkPlatform() {
  if (checking) return
  checking = true
  const start = performance.now()
  let status = 'Down'
  try {
    const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
    const html = await response.text()
    if (response.ok && new DOMParser().parseFromString(html, 'text/html').getElementById('root')) status = 'Operational'
  } catch {
    // Keep the failed result when the frontend shell cannot be reached.
  }
  checks = [{ at: new Date().toISOString(), status, responseMs: Math.round(performance.now() - start) }, ...checks].slice(0, 5)
  checking = false
  listeners.forEach(listener => listener())
}

export function useMonitoring(preview, revision = 0) {
  const local = useSyncExternalStore(subscribe, () => checks)
  const remote = useUserData(preview ? null : 'monitoring', revision, 'monitoring')
  const integrations = useUserData(preview ? null : 'integrations', revision, 'integration-health')
  useEffect(() => {
    if (!preview) return
    if (!checks.length || Date.now() - Date.parse(checks[0].at) >= interval) checkPlatform()
    if (!timer) timer = window.setInterval(checkPlatform, interval)
  }, [preview])
  const health = services.map(([id, name]) => {
    const connector = integrations.data?.platform?.[id]
    const source = remote.data?.health?.[id] ?? (connector?.verified ? connector : undefined)
    const history = (preview && id === 'platform' ? local : source?.checks ?? [])
      .filter(check => healthStatus(check) !== 'Unavailable')
      .sort((a, b) => Date.parse(checkedAt(b)) - Date.parse(checkedAt(a))).slice(0, 5)
    const last = history[0] ?? source
    const status = healthStatus(last)
    return { id, name, status, at: status === 'Unavailable' ? null : checkedAt(last), history,
      detail: status === 'Unavailable' ? 'Awaiting a verified health check.' : preview ? 'Test frontend availability check.' : last.detail ?? 'Latest recorded health check.' }
  })
  return { ...remote, health }
}

export function invoicePipeline(rows) {
  return [
    ['Created', rows],
    ['Validated', rows.filter(row => row.validation === 'Passed')],
    ['Peppol Delivered', rows.filter(row => row.exchange === 'Delivered')],
    ['FTA Reported', rows.filter(row => ['Reported', 'Confirmed'].includes(row.reporting))],
    ['FTA Confirmed', rows.filter(row => row.reporting === 'Confirmed')],
  ]
}

export function previewAlerts(rows, events, health) {
  const rejects = new Map()
  for (const event of [...events].reverse()) {
    if (event.sourceEvent !== 'FTA reporting rejected') continue
    const invoice = rows.find(row => row.id === event.resourceId && row.tenantId === event.tenantId)
    if (!invoice) continue
    const id = 'fta:' + invoice.tenantId + ':' + invoice.id
    if (!rejects.has(id)) rejects.set(id, { id, at: event.at, severity: 'Critical', service: 'FTA Connector', invoice,
      message: invoice.number + ' FTA reporting rejected: ' + event.error })
  }
  const alerts = [...rejects.values()]
  const unreported = rows.filter(row => row.reporting === 'Not reported')
  if (unreported.length) alerts.push({ id: 'fta-unreported', severity: 'Warning', service: 'FTA Reporting',
    message: unreported.length + ' of ' + rows.length + ' invoices not reported to FTA.' })
  if (health.filter(service => service.id !== 'platform').every(service => service.status === 'Unavailable')) {
    alerts.push({ id: 'integrations-unconfigured', severity: 'Warning', service: 'Integrations',
      message: 'Peppol Network and FTA Reporting status Unavailable — no integrations configured.' })
  }
  return alerts.map(alert => {
    const changes = events.filter(event => event.resourceId === alert.id)
    const latest = changes[0]
    return { ...alert, status: latest?.action === 'Monitoring alert resolved' ? 'Resolved' : latest ? 'Acknowledged' : 'Open',
      resolvedAt: latest?.action === 'Monitoring alert resolved' ? latest.at : null }
  })
}

