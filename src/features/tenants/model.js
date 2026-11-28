export const statuses = ['In Onboarding', 'Active', 'Suspended', 'Archived']
export const emirateCodes = {
  'Abu Dhabi': 'AUH', Dubai: 'DXB', Sharjah: 'SHJ', Ajman: 'AJM',
  'Umm Al Quwain': 'UAQ', 'Ras Al Khaimah': 'RAK', Fujairah: 'FUJ',
}
export const emirates = Object.keys(emirateCodes)
export const plans = ['Free', 'Startup', 'Business', 'Enterprise']
export const steps = ['Company details', 'Tax details', 'Participant ID', 'Company structure', 'First users', 'Peppol & SMP', 'Review & activate']
export const legalTypes = ['TL', 'EID', 'PAS', 'CD']
export const demoApprover = 'Amina Khan'
export const tenantPageSizes = [10, 25, 50]

export function participantId(tin) {
  return '0235:' + tin
}

export function validateTax({ vat, trn, tin }) {
  if (vat && (typeof trn !== 'string' || !/^1\d{12}03$/.test(trn))) return 'Enter a 15-digit TRN starting with 1 and ending in 03.'
  if (typeof tin !== 'string' || !/^\d{10}$/.test(tin)) return 'Enter a 10-digit TIN.'
  return ''
}

export function formatTenantDate(value) {
  return value ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }).format(new Date(value)) : '—'
}
