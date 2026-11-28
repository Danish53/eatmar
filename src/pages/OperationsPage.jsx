import { Link, useParams, useSearchParams } from 'react-router-dom'
import { navigation } from '../app/navigation.js'
import FoundationPage from './FoundationPage.jsx'
import { records } from '../features/operations/data.js'

export default function OperationsPage() {
  const { sectionId } = useParams()
  const [params, setParams] = useSearchParams()
  const section = navigation.flatMap(({ items }) => items).find(({ id }) => id === sectionId)
  const data = records[sectionId]
  if (!section || !data) return <FoundationPage missing />

  const { columns, rows, filterIndex = columns.length - 1 } = data
  const status = params.get('status')
  const visibleRows = status ? rows.filter((row) => row[filterIndex] === status) : rows

  return (
    <>
      <div className="page-heading"><div><h1>{section.label}</h1><p>Sample records from the demo workspace.</p></div><Link to="/dashboard">Back to dashboard</Link></div>
      <section className="panel">
        {status && <div className="filter-summary"><span>{columns[filterIndex]} <strong>{status}</strong></span><button type="button" onClick={() => setParams({})}>Clear filter</button></div>}
        <div className="table-scroll" tabIndex={0} role="region" aria-label={section.label}>
          <table>
            <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>{visibleRows.map((row) => <tr key={row[0]}>{row.map((value, index) => <td key={columns[index]}>{value}</td>)}</tr>)}</tbody>
          </table>
        </div>
        {visibleRows.length === 0 && <p className="empty-state">No sample records match this filter.</p>}
      </section>
    </>
  )
}
