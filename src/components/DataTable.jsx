export default function DataTable({ columns, rows, label, emptyMessage, className, onRowClick, rowKey = (row) => row.id }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className={className}>
        <thead><tr>{columns.map(({ id, label, className }) => (
          <th key={id} scope="col" className={className}>{label}</th>
        ))}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey(row, index)} onClick={onRowClick ? (event) => { if (!event.target.closest('a, button, summary, details, input, select')) onRowClick(row) } : undefined}>{columns.map(({ id, render, className }) => (
              <td key={id} className={className}>{render ? render(row) : row[id]}</td>
            ))}</tr>
          ))}
          {rows.length === 0 && <tr><td className="data-table-empty" colSpan={columns.length}>{emptyMessage}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
