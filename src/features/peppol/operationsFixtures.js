const scope = { environment: 'Sandbox', tenantId: 'sample-tenant-01', tenant: 'Sample Juniper Trading', entity: 'Sample Juniper Trading', legalEntityId: 'sample-entity-1', demo: true }
const participant = 'DEMO:BUYER'
const baseLookup = { ...scope, participant, scheme: 'Demo scheme', series: 'PREVIEW-DISCOVERY-1', accessPoint: 'Demo Access Point' }
const earlier = '2026-11-25T08:50:00+04:00'
const later = '2026-11-25T09:02:00+04:00'
export const demoLookups = [
  { ...baseLookup, id: 'demo-lookup-1', at: earlier, result: 'Failed', error: 'Timeout', safeDetails: 'The demo lookup timed out. The participant’s existence was not determined.' },
  { ...baseLookup, id: 'demo-lookup-2', at: later, result: 'Successful', metadata: 'DEMO-METADATA-1', documents: 'DEMO-DOCUMENT-TYPE', processes: 'DEMO-PROCESS-ID', endpointStatus: 'Recorded', endpoint: 'https://access-point.example.invalid/demo', transportProfile: 'Demo AS4 profile', source: 'Demo participant metadata' },
]
export const demoCatalogue = [
  { ...scope, id: 'demo-catalogue-platform', name: 'Invoice example', documentId: 'DEMO-PLATFORM-DOC', processName: 'Invoice exchange example', processId: 'DEMO-PLATFORM-PROCESS', source: 'Platform catalogue (demo)', status: 'Recorded' },
  { ...scope, id: 'demo-catalogue-participant', name: 'Invoice example', documentId: 'DEMO-DOCUMENT-TYPE', processName: 'Invoice exchange example', processId: 'DEMO-PROCESS-ID', participant, metadata: 'DEMO-METADATA-1', source: 'Participant discovery (demo)', status: 'Discovered', at: later },
]
export const demoFailures = [
  { ...scope, tenantId:'sample-tenant-02', tenant:'Sample Juniper Logistics', entity:'Sample Juniper Logistics', legalEntityId:'sample-entity-2', id:'demo-routing-1', transaction:'DEMO-TXN-002', transport:'DEMO-TRANSPORT-002', sender:'DEMO:SUPPLIER', receiver:participant, documentId:'DEMO-DOCUMENT-TYPE', processId:'DEMO-PROCESS-ID', stage:'SMP lookup', error:'Timeout', safeDetails:'The discovery attempt timed out before submission.', at:earlier, eligible:true },
  { environment:'Sandbox', demo:true, id:'demo-routing-2', transaction:'DEMO-TXN-006', transport:'DEMO-TRANSPORT-006', sender:'DEMO:SUPPLIER', receiver:'DEMO:UNKNOWN', stage:'Endpoint resolution', error:'Ambiguous routing', safeDetails:'The correct receiving legal entity could not be established.', at:later, eligible:false },
]
export const demoAccessPoints = [{ id:'demo-access-point', name:'Demo Access Point', provider:'DEMO-AP-01', environment:'Sandbox', status:'Not Checked', demo:true }]
export const demoCertificates = [{ id:'demo-certificate', reference:'DEMO-CERT-01', serial:'DEMO-SERIAL-01', issuer:'Demo issuer', accessPoint:'Demo Access Point', environment:'Sandbox', status:'Valid', expiry:new Date(Date.now()+15*86400000).toISOString().slice(0,10), owner:'Preview Operations', checked:later, demo:true }]
