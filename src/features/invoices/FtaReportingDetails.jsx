import TenantPill from '../tenants/TenantPill.jsx'
import { auditTime } from '../users/auditModel.js'
import { tddEvidence, tddHelp, tddPlaceholder } from './ftaModel.js'
import { ftaIncomplete } from './invoiceMonitoring.js'
import '../../styles/ftaReporting.css'

export function FtaFacts({ items }) {
  return <dl className="tenant-facts fta-facts">{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
}

export default function FtaReportingDetails({ row }) {
  const evidence = tddEvidence(row)
  return <div className="fta-details">
    {row.demo && row.reporting === 'Confirmed' && <p className="status-warning">TEST data — demo confirmation only, not a real FTA confirmation.</p>}
    <div className="fta-status-cards">
      <section className="panel tenant-record-content">
        <h3>Peppol delivery</h3>
        <FtaFacts items={[
          ['Status', <TenantPill value={row.exchange} />],
          ['Timestamp', auditTime(row.deliveredAt ?? row.transport?.deliveredAt ?? row.transport?.receiptAt)],
          ['Message ID', row.peppolMessageId ?? row.transport?.messageId ?? row.messageId],
        ]} />
      </section>
      <section className="panel tenant-record-content">
        <h3>FTA / TDD</h3>
        <FtaFacts items={[
          ['Status', <TenantPill value={row.reporting} />], ['TDD ID', evidence.id], ['Last attempted', auditTime(evidence.attempted)],
          ['FTA confirmation reference', evidence.confirmation], ['Confirmation time', auditTime(evidence.confirmedAt)],
          ...(row.reporting === 'Rejected' ? [['Reporting result', <TenantPill value="Failed" />], ['Error', evidence.error]] : []),
          ...(row.reporting === 'Withdrawn' ? [['Withdrawal reason', evidence.withdrawalReason], ['Correction invoice number', evidence.correctionNumber],
            ['Correction document ID', evidence.correctionDocumentId]] : []),
        ]} />
      </section>
    </div>
    {ftaIncomplete(row) && <p className="status-warning">Invoice incomplete — FTA reporting pending</p>}
    <section><h3>What the FTA status means</h3><p className="tenant-muted">{tddHelp[row.reporting]}</p></section>
    <section><h3>TDD submission</h3>
      {row.reporting === 'Not reported' ? <p className="tenant-muted">{tddPlaceholder}</p> :
        <FtaFacts items={[[ 'TDD ID', evidence.id ], ['Submission time', auditTime(evidence.submitted)], ['FTA confirmation reference', evidence.confirmation]]} />}
    </section>
  </div>
}
