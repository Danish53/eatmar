// Sample EmaraTax record: three separate tenants sharing one VAT Group TRN.
const sampleTaxGroup = { name: 'Juniper Tax Group', trn: '100000000200003', representativeId: 'sample-tenant-01', effectiveFrom: '2026-11-01', joinedAt: '2026-11-01', status: 'Active' }
// Each member's own TIN.
const sampleTaxGroupTins = { 'sample-tenant-01': '1000000001', 'sample-tenant-02': '1000000004', 'sample-tenant-03': '1000000005' }

function previewGrant(tenantId, at) {
  return { id: 'DEMO-GRANT-' + tenantId.replace('sample-tenant-', ''), status: 'Active', createdAt: at, appointedAt: at }
}

const companyNames = ['Sample Juniper Trading', 'Sample Juniper Logistics', 'Sample Juniper Retail', 'Sample Acacia Services', 'Sample Saffron Supplies', 'Sample Coral Works', 'Sample Amber Studio', 'Sample Indigo Materials', 'Sample Olive Foods', 'Sample Copper Labs', 'Sample Cedar Equipment']
export const sampleTenants = companyNames.map((name, index) => {
  const id = 'sample-tenant-' + String(index + 1).padStart(2, '0')
  const joinedAt = '2026-11-' + String(index + 10).padStart(2, '0') + 'T09:00:00Z'
  const identityIndex = index === 2 ? 3 : index === 3 ? 2 : index
  const status = index !== 1 && index % 3 === 1 ? 'In Onboarding' : 'Active'
  const hasIdentity = ['Active', 'Suspended', 'Pending Approval'].includes(status)
  const tin = hasIdentity ? String(1000000000 + identityIndex) : ''
  const ownTin = sampleTaxGroupTins[id] ?? tin
  return {
    id, tenantNumber: 'TEN-' + String(index + 1).padStart(3, '0'), name, legalName: name, sample: true, identityVersion: 2, source: 'EmaraTax', joinedAt, updatedAt: joinedAt,
    status, stage: status === 'In Onboarding' ? 'In Progress' : 'Complete',
    country: 'AE', emirate: index === 3 ? 'Abu Dhabi' : index > 3 && index % 2 ? 'Sharjah' : 'Dubai',
    type: index === 1 || index === 2 ? 'Subsidiary' : 'Parent Company',
    parentId: index === 1 || index === 2 ? 'sample-tenant-01' : '',
    legalEntityId: 'sample-entity-' + (index + 1),
    vatRegistered: hasIdentity ? true : undefined,
    grant: hasIdentity ? previewGrant(id, joinedAt) : undefined,
    mandates: index === 0 ? { fta: 'Active', peppol: 'Enabled' } : undefined,
    smp: index === 0 ? { id: 'DEMO-SMP-01', status: 'Registered' } : undefined,
    taxVerification: index === 0 ? 'Verified' : 'Not Provided',
    trn: tin ? tin + '00003' : '',
    vatGroup: sampleTaxGroupTins[id] ? { ...sampleTaxGroup } : undefined,
    profile: { legalId: index === 0 ? '112345678900003' : 'SAMPLE-REG-' + (index + 1), legalType: 'TL', email: 'team' + index + '@example.test', ...(index === 0 ? { tradeName: name, address: 'Sample Business Centre, Dubai', contactName: 'Sample Finance Team', website: 'https://juniper.example.test' } : {}) },
    tin: ownTin,
    participantId: ownTin ? '0235:' + ownTin : '',
    agreementSignedAt: index === 0 ? '2026-10-18' : undefined,
    email: 'team' + index + '@example.test',
    branches: index === 0 ? [
      { id: 'sample-branch-01', name: 'Sample warehouse', code: 'JUN-WH', address: 'Sample Industrial Area, Sharjah', contact: 'warehouse@example.test', city: 'Sharjah', emirate: 'Sharjah', country: 'AE', status: 'Active' },
      { id: 'sample-branch-02', name: 'Sample service desk', code: 'JUN-SD', address: 'Sample Business Centre, Sharjah', contact: 'service@example.test', city: 'Sharjah', emirate: 'Sharjah', country: 'AE', status: 'Inactive' },
    ] : [],
    documents: index === 0 ? [{ id: 'sample-doc-01', name: 'Sample trade licence', type: 'Trade License', uploaded: joinedAt, verification: 'Pending Verification' }] : [],
    audit: [{ id: id + '-created', action: 'Tenant created', actor: 'Sample Super Admin', at: joinedAt, before: null, after: { status: index === 2 ? 'Suspended' : status, name } }],
    users: [], invoiceRecords: [], certificates: [],
  }
})
