import { Building2, CircleCheck, CirclePause, ClipboardList } from 'lucide-react'
import { useTenantData } from './useTenantData.js'

const figures = [
  { label: 'Total Tenants', status: '', icon: Building2 },
  { label: 'Active Tenants', status: 'Active', icon: CircleCheck },
  { label: 'In Onboarding', status: 'In Onboarding', icon: ClipboardList },
  { label: 'Suspended Tenants', status: 'Suspended', icon: CirclePause },
]

function SummaryCard({ item, selected, onSelect, revision }) {
  const { label, status, icon: Icon } = item
  const query = new URLSearchParams({ pageSize: '10' })
  if (status) query.set('status', status)
  const { data, error } = useTenantData('?' + query.toString(), revision)

  return <button type="button" className="panel tenant-summary-card" aria-pressed={selected} onClick={() => onSelect(status)}>
    <span className="tenant-summary-icon"><Icon size={16} aria-hidden="true" /></span>
    <span><span>{label}</span><strong>{data?.total?.toLocaleString('en-US') ?? '—'}</strong></span>
    {!data && <span className="tenant-summary-note">{error ? 'Unavailable' : 'Loading…'}</span>}
  </button>
}

export default function TenantSummary({ status, onSelect, revision }) {
  return <div className="tenant-summary" aria-label="Tenant counts">
    {figures.map((item) => <SummaryCard key={item.label} item={item} revision={revision} selected={(status ?? '') === item.status} onSelect={onSelect} />)}
  </div>
}
