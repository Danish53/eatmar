import { readPlatformPolicy } from '../users/platformPolicy.js'
import { billingFixtures } from './commercialFixtures.js'
import { commercialSnapshot } from './commercialModel.js'

const storageKey = 'asp-billing-commercial-preview'

export function readCommercial() {
  const { billing } = readPlatformPolicy()
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (saved && ['plans','accounts','subscriptions','invoices','payments','usage','audit'].every(key => Array.isArray(saved[key]))) {
      return commercialSnapshot({ ...saved, freeQuotas: saved.freeQuotas ?? billingFixtures.freeQuotas }, undefined, billing.graceDays)
    }
  } catch { /* Reopen from the preview fixtures. */ }
  return commercialSnapshot(billingFixtures, undefined, billing.graceDays)
}

export function saveCommercial(next) {
  sessionStorage.setItem(storageKey, JSON.stringify(next))
}
