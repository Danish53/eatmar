import { platformDefaults } from '../src/features/users/platformSettingsModel.js'

let record = { ...platformDefaults, platform: { ...platformDefaults.platform, supportEmail: process.env.ASP_SUPPORT_EMAIL ?? '' } }

export function platformSettings() { return record }

export function updatePlatformSection(section, values) {
  const previous = record[section]
  if (!previous || typeof values !== 'object' || !values || Array.isArray(values)) throw new Error('Choose a valid settings section.')
  const number = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
  let updates
  switch (section) {
    case 'platform': {
      const name = typeof values.name === 'string' ? values.name.trim() : ''
      const supportEmail = typeof values.supportEmail === 'string' ? values.supportEmail.trim() : ''
      if (!name || name.length > 80 || supportEmail.length > 254 || !/^\S+@[^\s@]+\.\S+$/.test(supportEmail)) throw new Error('Enter a platform name and valid support email.')
      updates = { name, supportEmail }
      break
    }
    case 'security':
      if (!['tenant', 'required'].includes(values.tenantMfa) || ![30, 60, 480].includes(values.sessionMinutes) || ![1, 2, 24].includes(values.inviteHours)) throw new Error('Choose valid security settings.')
      updates = { tenantMfa: values.tenantMfa, sessionMinutes: values.sessionMinutes, inviteHours: values.inviteHours }
      break
    case 'billing':
      if (!number(values.graceDays, 0, 30)) throw new Error('Enter a grace period of 0 to 30 days.')
      updates = { graceDays: values.graceDays }
      break
    case 'invoicing':
      if (typeof values.emailNotifications !== 'boolean' || !Number.isSafeInteger(values.highPriorityHours) || values.highPriorityHours < 1) throw new Error('Enter a positive whole number of SLA hours.')
      updates = { emailNotifications: values.emailNotifications, highPriorityHours: values.highPriorityHours }
      break
    default: throw new Error('Choose a valid settings section.')
  }
  const next = Object.freeze({ ...previous, ...updates })
  if (Object.keys(values).some(key => !Object.hasOwn(updates, key))) throw new Error('Only editable fields can be saved.')
  record = { ...record, [section]: next }
  return { before: previous, after: next }
}
