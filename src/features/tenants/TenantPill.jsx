export default function TenantPill({ value }) {
  if (!value) return '—'
  return <span className={'tenant-status tenant-pill-' + value.toLowerCase().replaceAll(' ', '-')}>{value}</span>
}
