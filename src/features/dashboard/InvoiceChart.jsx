import { FileBarChart2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { sectionPath } from '../../app/navigation.js'
import { formatCount, invoiceCounts } from './data.js'
import { invoiceTrend, rangeLabel } from './ranges.js'

export default function InvoiceChart({ range, today }) {
  const points = invoiceTrend(range, today)
  const highest = Math.max(1, ...points.flatMap(({ sent, received }) => [sent, received]))
  const unit = highest > 1000 ? 500 : 100
  const ceiling = Math.ceil(highest / (unit * 2)) * unit * 2

  return (
    <section className="panel dashboard-panel invoice-chart" aria-labelledby="invoice-chart-title">
      <header className="panel-heading">
        <div>
          <h2 id="invoice-chart-title">Invoice activity</h2>
          <p>{rangeLabel(range)} · Sample trend</p>
        </div>
        <Link to={sectionPath('invoices')}>View invoices</Link>
      </header>
      {points.length ? <>
        <div className="dashboard-legend" aria-hidden="true">
          <span><i className="sent-key" /> Sent</span>
          <span><i className="received-key" /> Received</span>
        </div>
        <div className="dashboard-chart" aria-hidden="true">
          <div className="dashboard-chart-axis">
            {[ceiling, ceiling / 2, 0].map((value) => <span key={value}>{formatCount(value)}</span>)}
          </div>
          <div className="dashboard-chart-main">
            <div className="dashboard-chart-bars" style={{ '--chart-columns': points.length }}>
              {points.map(({ date, range: bucket, sent, received }) => (
                <div className="dashboard-bar-pair" key={date} title={bucket + ': ' + formatCount(sent) + ' sent, ' + formatCount(received) + ' received'}>
                  <span className="sent-key" style={{ height: (sent / ceiling * 100) + '%' }} />
                  <span className="received-key" style={{ height: (received / ceiling * 100) + '%' }} />
                </div>
              ))}
            </div>
            <div className="dashboard-chart-labels" style={{ '--chart-columns': points.length }}>
              {points.map(({ date, label }) => <span key={date}>{label}</span>)}
            </div>
          </div>
        </div>
        <ul className="dashboard-sr-only" aria-label="Invoice activity values">
          {points.map(({ date, range: bucket, sent, received }) => <li key={date}>{bucket}, {formatCount(sent)} sent, {formatCount(received)} received</li>)}
        </ul>
      </> : <div className="dashboard-empty"><FileBarChart2 size={19} aria-hidden="true" /><p>No sample invoice activity for this range.</p></div>}
      <details className="dashboard-invoice-totals">
        <summary>Invoice totals</summary>
        <table>
          <caption className="dashboard-sr-only">Sample invoice totals for today and this month</caption>
          <thead><tr><th scope="col">Measure</th><th scope="col">Today</th><th scope="col">This month</th></tr></thead>
          <tbody>{invoiceCounts.map(({ status, today, month }) => (
            <tr key={status}><th scope="row">{status}</th><td>{formatCount(today)}</td><td>{formatCount(month)}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </section>
  )
}

