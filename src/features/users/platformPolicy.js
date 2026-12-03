import { useSyncExternalStore } from 'react'
import { platformDefaults } from './platformSettingsModel.js'
import { userRequest } from './api.js'
import { staticPreview } from '../../app/previewMode.js'

const demoSlaKey = 'asp-demo-support-sla-hours'
function initialPolicy() {
  if (!staticPreview) return platformDefaults
  const hours = Number(sessionStorage.getItem(demoSlaKey))
  return Number.isSafeInteger(hours) && hours > 0 ? { ...platformDefaults, invoicing: { ...platformDefaults.invoicing, highPriorityHours: hours } } : platformDefaults
}
let policy = initialPolicy()
let inFlight
let generation = 0
const listeners = new Set()
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
export const readPlatformPolicy = () => policy
export const usePlatformPolicy = () => useSyncExternalStore(subscribe, readPlatformPolicy)
export function updatePlatformPolicy(next) {
  generation++
  policy = next
  listeners.forEach(listener => listener())
}
export function savePreviewSupportSla(hours) {
  if (!staticPreview || !Number.isSafeInteger(hours) || hours < 1) throw new Error('Enter a positive whole number of SLA hours.')
  sessionStorage.setItem(demoSlaKey, String(hours))
  return { ...policy, invoicing: { ...policy.invoicing, highPriorityHours: hours } }
}

export function loadPlatformPolicy() {
  if (staticPreview) return Promise.resolve(policy)
  const current = generation
  inFlight ??= userRequest('platform-settings/policy').then(next => {
    if (current === generation) updatePlatformPolicy(next)
  }).finally(() => { inFlight = undefined })
  return inFlight
}
