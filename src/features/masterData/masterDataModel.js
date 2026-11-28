const field = (key, label, options = {}) => ({ key, label, ...options })
const name = field('name', 'Name')
const code = field('code', 'Code')
const description = field('description', 'Description', { optional: true, long: true })
const status = field('status', 'Status', { options: ['Active', 'Inactive'] })

export const categories = {
  partners: { label: 'Business Partners', singular: 'Business Partner', fields: [
    field('name', 'Business name'), field('type', 'Partner type', { options: ['Customer', 'Supplier', 'Both'] }),
    field('taxId', 'TRN / TIN', { optional: true }), field('participant', 'Participant ID', { optional: true }),
    field('address', 'Address', { long: true }), field('terms', 'Default payment terms', { reference: 'terms', optional: true }), status,
  ] },
  items: { label: 'Items & Services', singular: 'Item or Service', fields: [
    name, field('code', 'Item code'), field('type', 'Type', { options: ['Item', 'Service'] }),
    field('unit', 'Unit of measure', { reference: 'units' }), field('price', 'Price (AED)', { number: true }),
    field('tax', 'VAT category', { reference: 'tax' }), status,
  ] },
  tax: { label: 'VAT & Tax Categories', singular: 'Tax Category', fields: [
    field('name', 'Category name'), field('code', 'Category code'), field('rate', 'VAT rate (%)', { number: true, max: 100 }), description, status,
  ] },
  currencies: { label: 'Currencies', singular: 'Currency', fields: [
    field('name', 'Currency name'), field('code', 'Currency code', { pattern: '[A-Za-z]{3}' }), field('symbol', 'Symbol'), status,
  ] },
  units: { label: 'Units of Measure', singular: 'Unit of Measure', fields: [field('name', 'Unit name'), field('code', 'Unit code'), description, status] },
  terms: { label: 'Payment Terms', singular: 'Payment Term', fields: [
    field('name', 'Payment term'), code, field('days', 'Number of days', { number: true, integer: true }), description, status,
  ] },
  codes: { label: 'Code Lists', singular: 'Code List', fields: [
    field('name', 'Code list name'), field('code', 'Identifier'), field('version', 'Current version'), status,
  ] },
}

const record = (id, fields) => ({ id, status: 'Active', ...fields })

export const sampleData = {
  partners: [
    record('bp-1', { name: 'Palm Coast Retail LLC', type: 'Customer', taxId: 'DEMO-TRN-001', participant: 'DEMO:PALMCOAST', address: 'Business Bay, Dubai', terms: 'NET30', used: true }),
    record('bp-2', { name: 'Cedar Supply Services', type: 'Supplier', address: 'Al Quoz, Dubai', terms: 'NET15' }),
    record('bp-3', { name: 'Harbour Studio LLC', type: 'Both', address: 'Al Reem Island, Abu Dhabi', terms: 'DUE', status: 'Inactive' }),
  ],
  items: [
    record('item-1', { name: 'Document storage box', code: 'BOX-001', type: 'Item', unit: 'EA', price: 24.5, tax: 'DEMO-STD', used: true }),
    record('item-2', { name: 'Installation service', code: 'SVC-001', type: 'Service', unit: 'HOUR', price: 180, tax: 'DEMO-STD' }),
  ],
  tax: [
    record('tax-1', { name: 'Standard-rated sample', code: 'DEMO-STD', rate: 5, description: 'Illustrative standard VAT category.', used: true }),
    record('tax-2', { name: 'Zero-rated sample', code: 'DEMO-ZERO', rate: 0, description: 'Illustrative category for zero-rated invoices.' }),
  ],
  currencies: [
    record('cur-1', { name: 'UAE Dirham', code: 'AED', symbol: 'AED', used: true }),
    record('cur-2', { name: 'US Dollar', code: 'USD', symbol: '$' }),
    record('cur-3', { name: 'Euro', code: 'EUR', symbol: '€' }),
  ],
  units: [
    record('unit-1', { name: 'Each', code: 'EA', description: 'A single item.', used: true }),
    record('unit-2', { name: 'Hour', code: 'HOUR', description: 'An hour of service.' }),
  ],
  terms: [
    record('term-1', { name: 'Due on receipt', code: 'DUE', days: 0, description: 'Payment due when the invoice is received.' }),
    record('term-2', { name: 'Net 15', code: 'NET15', days: 15 }),
    record('term-3', { name: 'Net 30', code: 'NET30', days: 30, used: true }),
  ],
  codes: [record('list-1', {
    name: 'Invoice references (demo)', code: 'DEMO-REF', version: 'Demo 1.1', updated: '2026-11-01', used: true,
    records: [
      record('code-1', { code: 'DEMO-ORDER', name: 'Order reference', description: 'Illustrative purchase order reference.', version: 'Demo 1.1' }),
      record('code-2', { code: 'DEMO-PROJ', name: 'Project reference', description: 'Illustrative project reference.', version: 'Demo 1.1' }),
    ],
    history: [{
      version: 'Demo 1.0', updated: '2026-10-01',
      records: [record('code-1', { code: 'DEMO-ORDER', name: 'Order reference', description: 'Illustrative purchase order reference.', version: 'Demo 1.0' })],
    }],
  })],
}

export function referenceOptions(field, data, current) {
  return data[field.reference].filter((row) => row.status === 'Active' || row.code === current)
}

export function validateRecord(category, input, data, existing) {
  const values = {}
  const errors = []
  for (const field of categories[category].fields) {
    const value = String(input[field.key] ?? '').trim()
    if (!value) {
      if (!field.optional) errors.push([field.label, 'This field is required.'])
      values[field.key] = ''
    } else if (field.options && !field.options.includes(value)) {
      errors.push([field.label, 'Choose ' + field.options.join(', ') + '.'])
    } else if (field.reference && !referenceOptions(field, data, existing?.[field.key]).some(({ code }) => code === value)) {
      errors.push([field.label, 'Use an active reference code from ' + categories[field.reference].label + '.'])
    } else if (field.number && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > (field.max ?? Infinity) || (field.integer && !Number.isInteger(Number(value))))) {
      errors.push([field.label, field.integer ? 'Enter a non-negative whole number.' : 'Enter a valid non-negative number' + (field.max ? ' up to ' + field.max : '') + '.'])
    } else if (field.pattern && !new RegExp('^(?:' + field.pattern + ')$').test(value)) {
      errors.push([field.label, 'Enter three letters.'])
    } else if (value.length > (field.long ? 500 : 120)) {
      errors.push([field.label, 'Value is too long.'])
    } else {
      values[field.key] = field.number ? Number(value) : field.key === 'code' ? value.toUpperCase() : value
    }
  }
  const uniqueKey = categories[category].fields.some(({ key }) => key === 'code') ? 'code' : 'name'
  if (values[uniqueKey] && data[category].some((row) => row.id !== existing?.id && row[uniqueKey].toLowerCase() === values[uniqueKey].toLowerCase())) {
    errors.push([uniqueKey, 'A record with this ' + uniqueKey + ' already exists.'])
  }
  return { values, errors }
}

export function saveMasterRecord(category, values, existing) {
  const next = { ...existing, ...values, id: existing?.id ?? crypto.randomUUID() }
  if (category !== 'codes') return next
  const changedVersion = existing && existing.version !== next.version
  return {
    ...next,
    updated: new Date().toISOString().slice(0, 10),
    records: (existing?.records ?? []).map((row) => ({ ...row, version: next.version })),
    history: changedVersion ? [{ version: existing.version, updated: existing.updated, records: existing.records }, ...existing.history] : existing?.history ?? [],
  }
}
