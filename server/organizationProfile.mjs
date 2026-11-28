import { createHash } from 'node:crypto'
import { legalTypes } from '../src/features/tenants/model.js'
import { addEvent, validateCompany } from './tenantDetails.mjs'

const roles = ['billing', 'technical', 'compliance']
const companyFields = ['name', 'licence', 'legalType', 'emirate', 'address', 'phone', 'contactEmail']

export function organizationProfile(tenant) {
  const locations = tenant.structure.filter(({ type }) => type === 'Location').map((unit) => ({
    id: unit.id, name: unit.name, status: unit.status ?? 'Active',
    branch: tenant.structure.find(({ id }) => id === unit.parentId)?.name,
  }))
  return {
    ...Object.fromEntries(companyFields.map((key) => [key, tenant[key] ?? ''])),
    tradeName: '', licenceExpiry: '', website: '', defaultLocation: '', currency: 'AED',
    numbering: {}, logo: '', contacts: {},
    ...tenant.organization, locations,
  }
}

function field(value, limit = 250) {
  if (typeof value !== 'string' || value.trim().length > limit) throw new Error('One or more profile fields are invalid.')
  return value.trim()
}

function auditData(profile) {
  const { locations, logo, numbering, contacts, ...fields } = profile
  return {
    ...fields,
    'Default location': locations.find(({ id }) => id === fields.defaultLocation)?.name ?? '—',
    'PDF logo': logo ? 'Uploaded · ' + createHash('sha256').update(logo).digest('hex').slice(0, 12) : 'None',
    ...Object.fromEntries(locations.map(({ id, name }) => ['Numbering · ' + name, numbering[id] || '—'])),
    ...Object.fromEntries(roles.map((role) => [role + ' contact', Object.values(contacts[role] ?? {}).filter(Boolean).join(' · ') || '—'])),
  }
}

export function saveOrganization(tenant, data) {
  if (['tin', 'trn', 'participant'].some((key) => Object.hasOwn(data, key))) throw new Error('Tax identifiers require separate platform approval.')
  const previous = organizationProfile(tenant)
  const company = Object.fromEntries(companyFields.map((key) => [key, field(data[key])]))
  const companyError = validateCompany({ ...company, contact: tenant.contact })
  if (companyError) throw new Error(companyError)
  if (!legalTypes.includes(company.legalType)) throw new Error('Select a legal registration type.')

  const expiry = field(data.licenceExpiry, 10)
  if (expiry && (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isFinite(Date.parse(expiry)) || new Date(expiry).toISOString().slice(0, 10) !== expiry)) throw new Error('Enter a valid trade licence expiry date.')

  const website = field(data.website)
  if (website && !/^https?:\/\/[^\s./]+(?:\.[^\s./]+)+(?:\/[^\s]*)?$/i.test(website)) throw new Error('Enter a website URL beginning with https:// or http://.')
  const currency = field(data.currency, 3).toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Enter a three-letter currency code.')
  const defaultLocation = field(data.defaultLocation, 100)
  if (defaultLocation && !previous.locations.some(({ id, status }) => id === defaultLocation && status === 'Active')) throw new Error('Select an active location as the default.')

  const logo = field(data.logo, 90_000)
  if (logo && !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)) throw new Error('Upload a PNG or JPEG logo.')
  if (logo) {
    const bytes = Buffer.from(logo.split(',')[1], 'base64')
    const signature = logo.startsWith('data:image/png') ? '89504e470d0a1a0a' : 'ffd8ff'
    if (bytes.length > 65_536 || !bytes.toString('hex', 0, signature.length / 2).startsWith(signature)) throw new Error('Upload a valid PNG or JPEG logo up to 64 KB.')
  }
  const numbering = Object.fromEntries(previous.locations.map(({ id }) => [id, field(data.numbering?.[id] ?? '', 32)]).filter(([, value]) => value))
  const contacts = Object.fromEntries(roles.map((role) => {
    const contact = data.contacts?.[role]
    const entry = { name: field(contact?.name ?? ''), email: field(contact?.email ?? ''), phone: field(contact?.phone ?? '') }
    if (entry.email && !/^\S+@[^\s@]+\.\S+$/.test(entry.email)) throw new Error('Enter a valid ' + role + ' contact email.')
    if (entry.phone && !/^\+?[\d ()-]{7,20}$/.test(entry.phone)) throw new Error('Enter a valid ' + role + ' contact phone.')
    return [role, entry]
  }))

  const organization = { tradeName: field(data.tradeName), licenceExpiry: expiry, website, defaultLocation, currency, logo, numbering, contacts }
  const before = auditData(previous)
  const after = auditData({ ...previous, ...company, ...organization })
  const changes = Object.keys(after).filter((key) => before[key] !== after[key])
  Object.assign(tenant, company, { organization })
  if (changes.length) addEvent(tenant, 'Organization profile updated',
    Object.fromEntries(changes.map((key) => [key, before[key]])),
    Object.fromEntries(changes.map((key) => [key, after[key]])),
  )
}
