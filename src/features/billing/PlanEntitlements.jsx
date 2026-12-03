import DataTable from '../../components/DataTable.jsx'

export const planEntitlements = [
  ['Invoices', 'Send and receive', 'Send and receive'], ['FTA Reporting','View','View'],
  ['Users & Roles','Up to 5 users','Up to 25 users'],
  ['API Keys','2,000 calls/month','10,000 calls/month'],
  ['Webhooks','Not included','Included'], ['ERP & SFTP','Not included','Separate agreement and approved specification required'],
  ['Certificates','Included','Included'], ['Reports','Basic','Full'], ['Priority support','Standard support','Priority support'],
].map(([name,starter,group])=>({id:name,name,starter,group}))

export function planFeatureAllowed(plan,feature) {
  const row = planEntitlements.find(item=>item.name===feature)
  const tier = { START:'starter', GROUP:'group' }[plan?.code]
  return Boolean(row && tier && row[tier]!=='Not included')
}

export default function PlanEntitlements() {
  return <section>
    <h3>Plan entitlements</h3>
    <DataTable className="tenant-table" label="Plan entitlements" rows={planEntitlements} columns={[
      {id:'name',label:'Module'}, {id:'starter',label:'Starter'}, {id:'group',label:'Group'},
    ]} />
    <p className="tenant-muted billing-usage-hint">At the API limit, API calls stop and portal invoices continue. SFTP requires a separate agreement.</p>
  </section>
}
