export const juniperGroupMemberAdded = { id:'juniper-group-member-added', action:'Group Member Added', at:'2026-10-18', actor:'Sample Super Admin', before:null, after:{member:'Sample Juniper Logistics', group:'Juniper group'} }

export function previewGrant(tenantId, at) {
  return { id: 'DEMO-GRANT-' + tenantId.replace('sample-tenant-', ''), status: 'Active', createdAt: at, appointedAt: at }
}

const companyNames = ['Sample Juniper Trading', 'Sample Juniper Logistics', 'Sample Juniper Retail', 'Sample Acacia Services', 'Sample Saffron Supplies', 'Sample Coral Works', 'Sample Amber Studio', 'Sample Indigo Materials', 'Sample Olive Foods', 'Sample Copper Labs', 'Sample Cedar Equipment']
export const sampleTenants = companyNames.map((name, index) => {
  const id = 'sample-tenant-' + String(index + 1).padStart(2, '0')
  const joinedAt = '2026-11-' + String(index + 10).padStart(2, '0') + 'T09:00:00Z'
  const status = index === 2 ? 'Suspended' : index !== 1 && index % 3 === 1 ? 'In Onboarding' : 'Active'
  return {
    id, name, legalName: name, sample: true, source: 'Super Admin', joinedAt, updatedAt: joinedAt,
    status, stage: status === 'In Onboarding' ? 'In Progress' : 'Complete',
    country: 'AE', emirate: index % 2 ? 'Sharjah' : 'Dubai',
    type: index === 1 || index === 2 ? 'Subsidiary' : 'Parent Company',
    parentId: index === 1 || index === 2 ? 'sample-tenant-01' : '',
    legalEntityId: 'sample-entity-' + (index + 1),
    vatRegistered: index === 0 ? true : undefined,
    grant: status === 'Active' ? previewGrant(id, joinedAt) : undefined,
    mandates: index === 0 ? { fta: 'Active', peppol: 'Enabled' } : undefined,
    smp: index === 0 ? { id: 'DEMO-SMP-01', status: 'Registered' } : undefined,
    taxVerification: index === 0 ? 'Verified' : 'Not Provided',
    trn: index === 0 ? '100000000012303' : '',
    profile: { legalId: index === 0 ? '112345678900003' : 'SAMPLE-REG-' + (index + 1), legalType: 'TL', email: 'team' + index + '@example.test', ...(index === 0 ? { tradeName: name, address: 'Sample Business Centre, Dubai', contactName: 'Sample Finance Team', website: 'https://juniper.example.test' } : {}) },
    tin: index === 0 ? '1000000000' : '',
    participantId: index === 0 ? '0235:1000000000' : '',
    agreementSignedAt: index === 0 ? '2026-10-18' : undefined,
    email: 'team' + index + '@example.test',
    branches: index === 0 ? [
      { id: 'sample-branch-01', name: 'Sample warehouse', code: 'JUN-WH', address: 'Sample Industrial Area, Sharjah', contact: 'warehouse@example.test', city: 'Sharjah', emirate: 'Sharjah', country: 'AE', status: 'Active' },
      { id: 'sample-branch-02', name: 'Sample service desk', code: 'JUN-SD', address: 'Sample Business Centre, Sharjah', contact: 'service@example.test', city: 'Sharjah', emirate: 'Sharjah', country: 'AE', status: 'Inactive' },
    ] : [],
    documents: index === 0 ? [{ id: 'sample-doc-01', name: 'Sample trade licence', type: 'Trade License', uploaded: joinedAt, verification: 'Pending Verification' }] : [],
    audit: [{ id: id + '-created', action: 'Tenant created', actor: 'Sample Super Admin', at: joinedAt, before: null, after: { status, name } }, ...(index === 0 ? [juniperGroupMemberAdded] : [])],
    users: [], invoiceRecords: [], certificates: [],
  }
})
