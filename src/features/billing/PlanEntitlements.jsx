import { Check } from 'lucide-react'
import DataTable from '../../components/DataTable.jsx'
import { entitlements } from './commercialModel.js'

export const planEntitlements = entitlements.filter(name => name !== 'Support SLA')
export const productDecision = 'Webhooks and ERP & SFTP are Group-only — our product decision, not an MoF rule.'
const restricted = ['Webhooks', 'ERP & SFTP']

export function planFeatureAllowed(plan, feature) {
  const name = feature === 'Reports & Support' ? 'Reports' : feature
  if (!plan || !entitlements.includes(name)) return false
  if (restricted.includes(name) && plan.code !== 'GROUP') return false
  return ['START', 'GROUP'].includes(plan.code) || plan.features?.includes(name) === true
}

export default function PlanEntitlements({ plans }) {
  return <>
    <DataTable className="tenant-table billing-table" label="Plan entitlements" rows={planEntitlements.map(name => ({ id: name, name }))} columns={[
      { id: 'name', label: 'Module' },
      ...plans.map(plan => ({ id: plan.id, label: plan.name, render: row => planFeatureAllowed(plan, row.name) ?
        <span className="billing-entitlement-check" role="img" aria-label="Included"><Check size={17} aria-hidden="true" /></span> : <span aria-label="Not included">—</span> })),
    ]} emptyMessage="No records yet" />
    <p className="tenant-muted">{productDecision}</p>
  </>
}
