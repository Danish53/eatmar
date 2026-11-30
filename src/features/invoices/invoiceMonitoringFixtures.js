const tenantA = { tenantId:'sample-tenant-01', tenant:'Sample Juniper Trading', legalEntityName:'Sample Juniper Trading', legalEntityId:'sample-entity-1' }
const tenantB = { tenantId:'sample-tenant-02', tenant:'Sample Juniper Logistics', legalEntityName:'Sample Juniper Logistics', legalEntityId:'sample-entity-2' }
const provider = { name:'Sample Juniper Trading', participant:'DEMO:SUPPLIER' }
const customer = { name:'Example Buyer' }
const issued = '2026-08-17'
const attempted = '2026-08-18T00:00:00+04:00'
const demoXml = '<?xml version="1.0" encoding="UTF-8"?>\n<DemoInvoice>\n  <InvoiceNumber>DEMO-AR-001</InvoiceNumber>\n  <Currency>AED</Currency>\n  <GrossAmount>1240</GrossAmount>\n</DemoInvoice>'
const event = (name,time,actor,result,reference,safeDetails) => ({ name,at:issued+'T'+time+'+04:00',actor,result,reference,safeDetails })

export const monitoringFixtures = [
  { id:'sample-ar-1', number:'DEMO-AR-001',direction:'AR', ...tenantA, seller:provider,buyer:customer,source:'ASP Portal',issued,dueDate:'2026-12-25',currency:'AED', netAmount:1180.95,taxAmount:59.05,grossAmount:1240,invoiceType:'Tax Invoice',businessStatus:'Submitted',validationStatus:'Passed',exchangeStatus:'Delivered',ftaStatus:'Rejected',lastAttemptedAt:attempted,originalTransactionRef:'DEMO-TXN-001',
    lines:[{number:1,description:'Sample business services',quantity:1,unit:'Unit',unitPrice:1180.95,taxCategory:'Standard',taxRate:5,taxAmount:59.05,netAmount:1180.95,grossAmount:1240}],
    originalXml:{content:demoXml,reference:'DEMO-DOC-001',storedAt:issued+'T09:02:00+04:00'},
    validation:{mapping:'Passed',schema:'Passed',businessRules:'Passed',ruleVersion:'DEMO-RULESET',at:issued+'T09:02:00+04:00',evidence:'DEMO-VAL-001'},
    transport:{environment:'Sandbox',accessPoint:'Demo Access Point',as4Status:'Submitted',messageId:'DEMO-AS4-001',mdnReference:'DEMO-MDN-001',documentTypeId:'DEMO-DOCUMENT-TYPE',processId:'DEMO-PROCESS-ID',sender:'DEMO:SUPPLIER',receiver:'DEMO:BUYER',id:'DEMO-MSG-001',events:[event('AS4 submitted','09:03:00','Demo Access Point','Submitted','DEMO-AS4-001'),event('MDN received','09:05:00','Demo Access Point','Received','DEMO-MDN-001')],submittedAt:issued+'T09:03:00+04:00',receiptStatus:'Received',receiptAt:issued+'T09:05:00+04:00',evidence:'DEMO-MDN-001'},
    reporting:{reference:'DEMO-FTA-001',submittedAt:attempted,acknowledgement:'Failed',errorCode:'DEMO-TDD-01',safeDetails:'Reporting incomplete. The FTA connector did not confirm this submission.'},
    integrationLogs:[{requestReference:'DEMO-REQ-001',correlationId:'DEMO-TXN-001',idempotencyKey:'demo-fixture-only-0001',requestedAt:issued+'T09:00:00+04:00',result:'Accepted'}],
    events:[event('Invoice created','09:00:00','ASP Portal','Submitted','DEMO-TXN-001'),event('Validation completed','09:02:00','Validation service','Passed','DEMO-VAL-001'),event('Peppol delivery recorded','09:05:00','Access Point','Delivered','DEMO-MDN-001'),{...event('FTA reporting rejected','09:06:00','Reporting service','Rejected','DEMO-FTA-001'),at:attempted}],
  },
  { id:'sample-ar-2',number:'DEMO-AR-002',direction:'AR',...tenantB,buyerName:'Example Customer',source:'ERP Integration',issued:'2026-11-26',currency:'AED',grossAmount:525,businessStatus:'Submitted',exchangeStatus:'Queued',originalTransactionRef:'DEMO-TXN-002' },
  { id:'sample-ar-3',number:'DEMO-AR-003',direction:'AR',...tenantA,buyerName:'Example Trading',source:'API Integration',issued:'2026-11-26',currency:'AED',grossAmount:650,businessStatus:'Rejected',validationStatus:'Failed',exchangeStatus:'Not Queued',validation:{issues:[{severity:'Error',rule:'DEMO-01',field:'Buyer account',safeDetails:'Buyer account reference is missing.'}]} },
  { id:'sample-ap-1',number:'DEMO-AP-001',direction:'AP',...tenantB,supplierName:'Example Supplier',buyerName:'Sample Juniper Logistics',source:'Peppol Network',issued:'2026-11-27',currency:'AED',grossAmount:735,receiptStatus:'Received',validationStatus:'Passed',erpDeliveryStatus:'Delivered',originalTransactionRef:'DEMO-TXN-004' },
  { id:'sample-ap-2',number:'DEMO-AP-002',direction:'AP',...tenantA,supplierName:'Example Distribution',buyerName:'Sample Juniper Trading',source:'SFTP',issued:'2026-11-27',currency:'AED',grossAmount:300,receiptStatus:'Received',erpDeliveryStatus:'Pending' },
  { id:'sample-ap-3',number:'DEMO-AP-003',direction:'AP',supplierName:'Example Supplies',source:'Peppol Network',issued:'2026-11-27',receiptStatus:'Received',routingStatus:'Quarantined',routing:{safeDetails:'The receiving legal entity could not be resolved.'},originalTransactionRef:'DEMO-TXN-006' },
].map(row => ({ ...row,demo:true }))
