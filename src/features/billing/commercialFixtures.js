const month = (offset) => {
  const now=new Date('2026-12-01T00:00:00Z')
  return new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+offset,1)).toISOString().slice(0,7)
}
export const billingMonth = month(0)
const signedAt = month(-2) + '-18'
const starterOverageRate = 0.50
const acaciaUsage = { ar: 520, ap: 130 }
const starterLimit = 500
const overageDocuments = acaciaUsage.ar + acaciaUsage.ap - starterLimit
const overUsageCharge = overageDocuments * starterOverageRate
const vatAmount = Math.round((149 + overUsageCharge) * 5) / 100
export const billingFixtures = {
  freeQuotas:['sample-tenant-01'].map(entityId => ({ entityId, tin:'1000000001', signedAt, annualLimit:100, directions:['AR','AP'], snapshot:{ start:signedAt, used:100 } })),
  plans:[
    {id:'DEMO-PLAN-START',name:'Starter',code:'START',cycle:'Monthly',price:149,currency:'AED',users:5,entities:1,invoices:starterLimit,overageRate:starterOverageRate,api:2000,storage:10,support:'Standard',status:'Active',features:['ASP Portal','API access'],restrictions:'Single legal entity.'},
    {id:'DEMO-PLAN-GROUP',name:'Group',code:'GROUP',cycle:'Yearly',price:3600,currency:'AED',users:25,entities:5,invoices:2000,api:10000,storage:50,support:'Priority',status:'Active',features:['ASP Portal','API access','ERP integration'],restrictions:'SFTP requires a separate agreement.'},
  ],
  accounts:[
    {id:'DEMO-BA-01',name:'Juniper group account',tenantId:'sample-tenant-01',payerName:'Example Commercial Services',payerRef:'DEMO-PAYER-01',agreement:'DEMO-AGREEMENT-01',signedAt,model:'Group Billing',entityIds:['sample-tenant-01','sample-tenant-02','sample-tenant-03'],status:'Active'},
    {id:'DEMO-BA-02',name:'Acacia individual account',tenantId:'sample-tenant-04',payerName:'Sample Acacia Services',payerRef:'DEMO-PAYER-02',agreement:'DEMO-AGREEMENT-02',model:'Individual Billing',entityIds:['sample-tenant-04'],status:'Active'},
  ],
  subscriptions:[
    {id:'DEMO-SUB-01',accountId:'DEMO-BA-01',planId:'DEMO-PLAN-GROUP',rate:3600,cycle:'Yearly',start:month(-2)+'-01',renewal:month(10)+'-01',status:'Active'},
    {id:'DEMO-SUB-02',accountId:'DEMO-BA-02',planId:'DEMO-PLAN-START',rate:149,cycle:'Monthly',start:billingMonth+'-01',renewal:month(1)+'-01',status:'Past due'},
  ],
  invoices:[
    {id:'DEMO-BILL-001',number:'DEMO-BILL-001',issuer:'Example ASP Billing LLC',issuerId:'DEMO-ISSUER-01',payerName:'Example Commercial Services',payerRef:'DEMO-PAYER-01',accountId:'DEMO-BA-01',subscriptionId:'DEMO-SUB-01',issued:month(-1)+'-01',due:month(-1)+'-15',amount:3600,planCharge:3600,currency:'AED',status:'Paid'},
    {id:'DEMO-BILL-002',number:'DEMO-BILL-002',issuer:'Example ASP Billing LLC',issuerId:'DEMO-ISSUER-01',payerName:'Sample Acacia Services',payerRef:'DEMO-PAYER-02',accountId:'DEMO-BA-02',subscriptionId:'DEMO-SUB-02',issued:'2026-11-28',due:'2026-11-30',amount:149 + overUsageCharge + vatAmount,planCharge:149,overageDocuments,overageRate:starterOverageRate,overUsageCharge,vatAmount,currency:'AED',status:'Overdue'},
  ],
  payments:[
    {id:'DEMO-PAY-01',accountId:'DEMO-BA-01',subscriptionId:'DEMO-SUB-01',invoiceId:'DEMO-BILL-001',paidAt:month(-1)+'-04',amount:3600,currency:'AED',method:'Bank Transfer',transaction:'DEMO-TXN-01',receipt:'DEMO-RECEIPT-01',status:'Paid'},
  ],
  usage:[-2,-1,0].flatMap(offset=>[
    {entityId:'sample-tenant-01',month:month(offset),ar:1200+offset*40,ap:525,api:6700,storage:26},
    {entityId:'sample-tenant-02',month:month(offset),ar:250+offset*15,ap:120,api:1200,storage:6},
    {entityId:'sample-tenant-04',month:month(offset),ar:acaciaUsage.ar+offset*12,ap:acaciaUsage.ap,api:2300,storage:8},
  ]),
  audit:[],
}
