const number = new Intl.NumberFormat('en-GB')

export default function TenantInvoiceSummary({ tenant, permissions, onboarding }) {
  const records = tenant.invoiceRecords ?? []
  const canReadSent = permissions.has('invoices:view-sent')
  const canReadReceived = permissions.has('invoices:view-received')
  const sent = records.filter(({ direction }) => direction === 'AR').length
  const received = records.filter(({ direction }) => direction === 'AP').length
  const metrics = [
    ...(canReadSent && canReadReceived ? [['Total invoices', sent + received]] : []),
    ...(canReadSent ? [['Sent invoices', sent]] : []),
    ...(canReadReceived ? [['Received invoices', received]] : []),
  ]

  if (!metrics.length && !onboarding) return null
  return <dl className="tenant-record-metrics">
    {metrics.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{number.format(count)}</dd></div>)}
    {onboarding && <div><dt>Onboarding progress</dt><dd>{onboarding}</dd></div>}
  </dl>
}
