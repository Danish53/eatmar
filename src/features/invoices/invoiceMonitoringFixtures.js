import demoXml from './demo-ar-001.xml?raw'

const tenantA = { tenantId:'sample-tenant-01', tenant:'Sample Juniper Trading', legalEntityName:'Sample Juniper Trading', legalEntityId:'sample-entity-1' }
const tenantB = { tenantId:'sample-tenant-02', tenant:'Sample Juniper Logistics', legalEntityName:'Sample Juniper Logistics', legalEntityId:'sample-entity-2' }
const provider = { name:'Sample Juniper Trading' }
const customer = { name:'Example Buyer', participantId:'0235:9900000098', address:'Sample Business Centre, Dubai', country:'AE' }
const issued = '2026-08-17'
const attempted = '2026-08-18T00:00:00+04:00'
const event = (name,time,actor,result,reference,safeDetails) => ({ name,at:issued+'T'+time+'+04:00',actor,result,reference,safeDetails })

export const monitoringFixtures = [
  { id:'sample-ar-1', uuid:'48c0dcae-d0e5-4dc1-8899-550000000001', originalXml:{content:demoXml,reference:'DEMO-AR-001'}, number:'DEMO-AR-001',direction:'AR', ...tenantA, branchId:'sample-branch-01', routingStatus:'Resolved', seller:provider,buyer:customer,source:'ASP Portal',issued,dueDate:'2026-12-25',currency:'AED', netAmount:1180.95,taxAmount:59.05,grossAmount:1240,invoiceType:'Tax Invoice',businessStatus:'Submitted',validationStatus:'Passed',exchangeStatus:'Delivered',ftaStatus:'Rejected',lastAttemptedAt:attempted,originalTransactionRef:'DEMO-TXN-001',
    lines:[{number:1,description:'Sample business services',quantity:1,unit:'Unit',unitPrice:1180.95,taxCategory:'Standard',taxRate:5,taxAmount:59.05,netAmount:1180.95,grossAmount:1240}],
    validation:{mapping:'Passed',schema:'Passed',businessRules:'Passed',ruleVersion:'DEMO-RULESET',at:issued+'T09:02:00+04:00',evidence:'DEMO-VAL-001'},
    transport:{environment:'Sandbox',accessPoint:'Demo Access Point',as4Status:'Submitted',messageId:'DEMO-AS4-001',mdnReference:'DEMO-MDN-001',documentTypeId:'urn:peppol:pint:billing-1@ae-1',processId:'urn:peppol:bis:billing',receiver:customer.participantId,id:'DEMO-MSG-001',events:[event('AS4 submitted','09:03:00','Demo Access Point','Submitted','DEMO-AS4-001'),event('MDN received','09:05:00','Demo Access Point','Received','DEMO-MDN-001')],submittedAt:issued+'T09:03:00+04:00',receiptStatus:'Received',receiptAt:issued+'T09:05:00+04:00',evidence:'DEMO-MDN-001'},
    reporting:{reference:'DEMO-FTA-001',submittedAt:attempted,acknowledgement:'Failed',errorCode:'DEMO-TDD-01',safeDetails:'Reporting incomplete. The FTA connector did not confirm this submission.'},
    integrationLogs:[{requestReference:'DEMO-REQ-001',correlationId:'DEMO-TXN-001',idempotencyKey:'demo-fixture-only-0001',requestedAt:issued+'T09:00:00+04:00',result:'Accepted'}],
    events:[event('Invoice created','09:00:00','ASP Portal','Submitted','DEMO-TXN-001'),event('Validation completed','09:02:00','Validation service','Passed','DEMO-VAL-001'),event('Peppol delivery recorded','09:05:00','Access Point','Delivered','DEMO-MDN-001'),{...event('FTA reporting rejected','09:06:00','Reporting service','Rejected','DEMO-FTA-001'),at:attempted}],
  },
  { id:'sample-ar-2',number:'DEMO-AR-002',direction:'AR',...tenantB,buyerName:'Example Customer',source:'ERP Integration',issued:'2026-11-26',currency:'AED',grossAmount:525,businessStatus:'Submitted',validationStatus:'Passed',exchangeStatus:'Queued',originalTransactionRef:'DEMO-TXN-002' },
  { id:'sample-ar-3',number:'DEMO-AR-003',direction:'AR',...tenantA,buyerName:'Example Trading',source:'API Integration',issued:'2026-11-26',currency:'AED',grossAmount:650,businessStatus:'Submitted',validationStatus:'Passed',exchangeStatus:'Not Queued' },
  { id:'sample-ap-1',number:'DEMO-AP-001',direction:'AP',...tenantA,supplierName:'Example Supplier',buyerName:'Sample Juniper Trading',source:'Peppol Network',issued:'2026-11-27',currency:'AED',grossAmount:240,receiptStatus:'Received',validationStatus:'Passed',erpDeliveryStatus:'Delivered',originalTransactionRef:'DEMO-TXN-004',events:[{name:'Invoice received',at:attempted,actor:'Peppol Network',result:'Received',reference:'DEMO-TXN-004'}] },
  { id:'sample-ap-2',number:'DEMO-AP-002',direction:'AP',...tenantA,supplierName:'Example Distribution',buyerName:'Sample Juniper Trading',source:'SFTP',issued:'2026-11-27',currency:'AED',grossAmount:300,receiptStatus:'Received',validationStatus:'Passed',erpDeliveryStatus:'Pending' },
  { id:'sample-ap-3',number:'DEMO-AP-003',direction:'AP',...tenantA,buyerName:'Sample Juniper Trading',grossAmount:735,issued:'2026-11-27',currency:'AED',supplierName:'Example Supplies',exchangeStatus:'Delivered',ftaStatus:'Confirmed',tddId:'DEMO-TDD-001',reporting:{submittedAt:'2026-11-27T10:00:00+04:00',confirmationReference:'DEMO-FTA-CONF-001',confirmedAt:'2026-11-27T10:05:00+04:00'},source:'Peppol Network',issued:'2026-11-27',receiptStatus:'Received',validationStatus:'Passed',routingStatus:'Resolved',originalTransactionRef:'DEMO-TXN-006' },
].map(row => ({ ...row,demo:true }))
