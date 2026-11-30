import { useState } from 'react'
import DataTable from '../../components/DataTable.jsx'
import TenantPill from '../tenants/TenantPill.jsx'
import { auditMessage, auditTime, auditTransition } from './auditModel.js'
import '../../styles/auditLogs.css'

const column = (id, label, render) => ({ id, label, render })
export default function AuditTable({ rows, scope, label = 'Audit Logs', emptyMessage = 'No records match this view.', paginate = false }) {
  const [pageIndex, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / 20))
  const page = Math.min(pageIndex, pages)
  const visible = paginate ? rows.slice((page - 1) * 20, page * 20) : rows
  const columns = [
    column('at', 'Date/Time', row => auditTime(row.at)),
    column('actor', 'Actor', row => <>{row.actor}{row.actorEmail && <small className="tenant-muted audit-actor-email">{row.actorEmail}</small>}</>),
    column('action', 'Action'),
    ...(scope === 'tenant' ? [] : [column('category', 'Category', row => <TenantPill value={row.category} />)]),
    ...(scope === 'tenant' || scope === 'role' ? [] : [column('tenant', 'Tenant')]),
    column('changes', 'Before → After', auditTransition),
    column('reason', 'Reason / Error', row => <span className="audit-message">{auditMessage(row)}</span>),
    column('result', 'Result', row => <TenantPill value={row.result} />),
  ]
  return <>
    <DataTable className="tenant-table audit-table" label={label} rows={visible} columns={columns} emptyMessage={emptyMessage} />
    {paginate && <footer className="tenant-pagination"><span>{rows.length} records · Page {page} of {pages}</span><div>
      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
    </div></footer>}
  </>
}
