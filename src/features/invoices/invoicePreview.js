export const documentTypes = ['Tax Invoice', 'Tax Credit Note', 'Self-billed Invoice', 'Self-billed Credit Note', 'Commercial Invoice', 'Invoice Out of Scope of Tax']
export const sources = ['Portal', 'ERP', 'API', 'Peppol']
export const deliveryStates = ['Pending', 'Processing', 'Delivered', 'Failed', 'Rejected']
export const receiptStates = ['Received', 'Processing', 'Rejected']
export const reportingStates = ['Pending', 'Reported', 'Failed']
const tenants = [
  ['Meridian Trading LLC', 'Wholesale Division', 'Dubai Branch', 'Dubai office', 'DEMO:MERIDIAN'],
  ['Cedar Logistics LLC', '', 'Abu Dhabi Branch', 'Mussafah warehouse', 'DEMO:CEDAR'],
  ['Palm Coast Retail LLC', 'Retail Division', '', 'Sharjah office', 'DEMO:PALM'],
]
const partners = ['Harbour Studio LLC', 'Dune Supply LLC', 'Oasis Services LLC', 'Atlas Materials LLC']
const sentCases = [
  ['Delivered', 'Pending', 'Portal'], ['Delivered', 'Failed', 'ERP'], ['Delivered', 'Reported', 'API', true],
  ['Rejected', 'Pending', 'Portal'], ['Failed', 'Pending', 'ERP'], ['Processing', 'Pending', 'API'],
  ['Delivered', 'Reported', 'Portal'], ['Pending', 'Pending', 'ERP'], ['Delivered', 'Reported', 'API'],
  ['Delivered', 'Reported', 'ERP'], ['Failed', 'Pending', 'API'], ['Delivered', 'Reported', 'Portal'],
]
const receivedCases = [
  ['Received', 'Reported', 'Peppol'], ['Processing', 'Pending', 'Peppol'], ['Rejected', 'Pending', 'Peppol'],
  ['Received', 'Pending', 'ERP'], ['Received', 'Reported', 'API'], ['Received', 'Reported', 'Portal'],
  ['Processing', 'Pending', 'API'], ['Received', 'Failed', 'Peppol'], ['Received', 'Reported', 'Peppol'],
  ['Received', 'Reported', 'Peppol'], ['Received', 'Pending', 'Peppol'], ['Received', 'Reported', 'Peppol'],
]

function makeInvoices(direction, scenarios) {
  return scenarios.map(([state, fta, source, missingId], index) => {
    const [tenant, groupUnit, branch, location, participant] = tenants[index % tenants.length]
    const partner = partners[index % partners.length]
    const counterparty = { name: partner, participant: 'DEMO:' + partner.split(' ')[0].toUpperCase(), trn: 'DEMO-TRN-' + String(index + 1).padStart(3, '0') }
    const owner = { name: tenant, participant, trn: 'DEMO-TRN-T' + (index % tenants.length + 1) }
    const document = documentTypes[index % documentTypes.length]
    const amount = 650 + index * 125
    const tax = [documentTypes[4], documentTypes[5]].includes(document) ? 0 : amount * .05
    const issued = '2026-11-' + String(24 - index).padStart(2, '0')
    return {
      id: (direction === 'AR' ? '10000000' : '20000000') + '-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
      number: direction + '-2026-' + String(1250 - index),
      direction, tenant, groupUnit, branch, location, partner, issued, document, source, state, fta,
      currency: 'AED', amount, tax, total: amount + tax, payment: 'Net 30',
      seller: direction === 'AR' ? owner : counterparty,
      buyer: direction === 'AR' ? counterparty : owner,
      messageId: !missingId && (state === 'Delivered' || (direction === 'AP' && source === 'Peppol')) ? 'DEMO-MSG-' + direction + '-' + (index + 1) : '',
      reference: fta === 'Reported' ? 'DEMO-FTA-' + direction + '-' + (index + 1) : '',
      marked: direction === 'AP' && index === 8,
    }
  })
}

export const previewInvoices = [...makeInvoices('AR', sentCases), ...makeInvoices('AP', receivedCases)]
export const missingMessage = (row) => row.direction === 'AR' && row.state === 'Delivered' && !row.messageId
export const awaitingReport = (row) => row.direction === 'AR' && row.state === 'Delivered' && row.fta !== 'Reported'
export const requiresAttention = (row) => missingMessage(row) || awaitingReport(row) || row.fta === 'Failed' || ['Failed', 'Rejected'].includes(row.state)

export function retryRule(row) {
  if (row.direction !== 'AR') return null
  if (row.state === 'Rejected') return { allowed: false, reason: 'Validation-rejected invoices cannot be resent.' }
  if (row.fta === 'Failed') return { allowed: true }
  if (row.state === 'Delivered') return { allowed: false, reason: 'This invoice has already been delivered and cannot be resent.' }
  return { allowed: false, reason: 'Only failed FTA reporting can be retried in this preview.' }
}

export const money = (amount, currency = 'AED') => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount)
