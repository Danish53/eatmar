import { useSyncExternalStore } from 'react'
import { platformDefaults } from './platformSettingsModel.js'
import { userRequest } from './api.js'
import { staticPreview } from '../../app/previewMode.js'

let policy = platformDefaults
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
export function loadPlatformPolicy() {
  if (staticPreview) return Promise.resolve(policy)
  const current = generation
  inFlight ??= userRequest('platform-settings/policy').then(next => {
    if (current === generation) updatePlatformPolicy(next)
  }).finally(() => { inFlight = undefined })
  return inFlight
}
