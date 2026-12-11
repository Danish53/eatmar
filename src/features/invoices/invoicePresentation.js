import { formatTenantDate } from '../tenants/model.js'
import { isDraft, normalized } from './invoiceMonitoring.js'

export const statusOptions = ['Draft', 'Created', 'Validated', 'Peppol Delivered', 'Peppol Rejected', 'FTA Reported', 'FTA Failed']
export const documentLabels = { 380: 'Tax Invoice', 381: 'Tax Credit Note', 389: 'Self-billed Invoice', 261: 'Self-billed Credit Note', 480: 'Out of scope', 81: 'Credit Note out of scope' }

export function invoiceStatus(row) {
  if (isDraft(row)) return 'Draft'
  if (row.reporting === 'Rejected') return 'FTA Failed'
  if (['Reported', 'Confirmed'].includes(row.reporting)) return 'FTA Reported'
  if (row.exchange === 'Delivered') return 'Peppol Delivered'
  if (row.exchange === 'Failed') return 'Peppol Rejected'
  return normalized(row.validation) === 'passed' ? 'Validated' : 'Created'
}

export function transportStatus(row) {
  const state = normalized(row.exchangeStatus ?? row.deliveryStatus ?? row.delivery ?? row.exchange)
  if (['delivered', 'rejected', 'failed'].includes(state)) return state[0].toUpperCase() + state.slice(1)
  if (['submitted', 'sending', 'processing', 'in progress'].includes(state)) return 'Sending'
  if (state === 'queued') return 'Queued'
  return undefined
}

export const invoiceDate = value => Number.isFinite(Date.parse(value)) ? formatTenantDate(value) : '—'
const decimal = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const invoiceMoney = (value, currency) => value != null && value !== '' && Number.isFinite(Number(value)) && currency ? currency + ' ' + decimal.format(value) : '—'
export const tenantInvoicePath = id => '/super-admin/tenants/' + encodeURIComponent(id)

export function downloadEvidence(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name.replace(/[^\w.-]/g, '_')
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function encodeCsv(rows) {
  return rows.map(row => row.map(value => {
    const cell = String(value ?? '')
    const safe = typeof value === 'string' && /^[\s]*[=+@-]/.test(cell) ? "'" + cell : cell
    return '"' + safe.replaceAll('"', '""') + '"'
  }).join(',')).join('\r\n')
}

