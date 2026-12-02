import { sampleTenants } from '../tenants/tenantPreviewData.js'
import { previewSeats } from '../users/previewPeople.js'
import { readPlatformPolicy } from '../users/platformPolicy.js'
import { billingFixtures } from './commercialFixtures.js'
import { commercialSnapshot } from './commercialModel.js'

const storageKey = 'asp-billing-commercial-preview'

export function readCommercial() {
  const { billing } = readPlatformPolicy()
  const seats = Object.fromEntries(sampleTenants.map(row => [row.id, previewSeats(row.id)]))
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (saved && ['plans','accounts','subscriptions','invoices','payments','usage','audit'].every(key => Array.isArray(saved[key]))) {
      return commercialSnapshot({ ...saved, seats, usage: billingFixtures.usage, freeQuotas: billingFixtures.freeQuotas,
        invoices: saved.invoices.map(row => ({ ...row, id: row.number ?? row.id })),
        payments: saved.payments.map(row => ({ ...row, invoiceId: saved.invoices.find(invoice => invoice.id === row.invoiceId)?.number ?? row.invoiceId })) }, undefined, billing.graceDays)
    }
  } catch { /* Reopen from the preview fixtures. */ }
  return commercialSnapshot({ ...billingFixtures, seats }, undefined, billing.graceDays)
}

export function saveCommercial(next) {
  sessionStorage.setItem(storageKey, JSON.stringify(next))
}
