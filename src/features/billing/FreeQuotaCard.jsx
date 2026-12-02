export default function FreeQuotaCard({ quota, tenant, missingText = 'Not available — check subscription' }) {
  return <section className="panel tenant-record-content billing-panel">
    <h3>{tenant ? 'Free quota · ' + tenant : 'Free quota'}</h3>
    {quota ? <dl className="tenant-facts billing-facts">
      <div><dt>Free used</dt><dd>{quota.used == null ? 'Not available' : quota.used + ' / ' + quota.limit}</dd></div>
      <div><dt>Free remaining</dt><dd>{quota.remaining ?? 'Not available'}</dd></div>
      <div><dt>Reset date</dt><dd><time dateTime={quota.reset}>{quota.reset}</time></dd></div>
    </dl> : <p className="tenant-muted">{missingText}</p>}
  </section>
}
