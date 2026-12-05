import { Eye } from 'lucide-react'
import { UserDialog } from './UserAdminControls.jsx'
import { useState } from 'react'
import DataTable from '../../components/DataTable.jsx'
import TenantPill from '../tenants/TenantPill.jsx'
import { auditMessage, auditTime, auditTransition, auditValue } from './auditModel.js'
import '../../styles/auditLogs.css'

const column = (id, label, render) => ({ id, label, render })
export default function AuditTable({ rows, scope, label = 'Audit Logs', emptyMessage = 'No records match this view.', paginate = false, details = false, initialEventId }) {
  const [selection,setSelected] = useState(undefined)
  const selected = selection === undefined ? rows.find(row => row.id === initialEventId) : selection
  const [pageIndex, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / 20))
  const page = Math.min(pageIndex, pages)
  const visible = paginate ? rows.slice((page - 1) * 20, page * 20) : rows
  const view = row => <button type="button" className="tenant-row-action" aria-label={'View ' + row.action} onClick={() => setSelected(row)}><Eye size={15} aria-hidden="true" /></button>
  const columns = scope === 'tenant-detail' ? [
    column('at', 'Timestamp', row => auditTime(row.at)), column('actor', 'User'), column('action', 'Action'),
    column('entity', 'Entity', row => row.entity ?? row.targetType ?? row.invoiceNumber ?? row.category ?? '—'),
    column('details', 'Details', row => <>{auditTransition(row)}{(row.reason || row.error) && <small className="tenant-muted audit-actor-email">{auditMessage(row)}</small>}</>),
    column('result', 'Result', row => <TenantPill value={row.result} />),
    { ...column('actions', 'Actions', view), className: 'tenant-detail-action-cell' },
  ] : [
    column('at', 'Date/Time', row => auditTime(row.at)),
    column('actor', 'Actor', row => <>{row.actor}{row.actorEmail && <small className="tenant-muted audit-actor-email">{row.actorEmail}</small>}</>),
    column('action', 'Action'),
    ...(scope === 'tenant' ? [] : [column('category', 'Category', row => <TenantPill value={row.category} />)]),
    ...(scope === 'tenant' || scope === 'role' ? [] : [column('tenant', 'Tenant')]),
    column('changes', 'Before → After', auditTransition),
    column('reason', 'Reason / Error', row => <span className="audit-message">{auditMessage(row)}</span>),
    column('result', 'Result', row => <TenantPill value={row.result} />),
    ...(details ? [column('actions','Actions',row=><button type="button" className="tenant-row-action" aria-label={'View '+row.action} onClick={()=>setSelected(row)}><Eye size={15} /></button>)] : []),
  ]
  return <>
    <DataTable className="tenant-table audit-table" label={label} rows={visible} columns={columns} emptyMessage={emptyMessage} />
    {paginate && <footer className="tenant-pagination"><span>{rows.length} records · Page {page} of {pages}</span><div>
      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
    </div></footer>}
    {selected && <UserDialog title={selected.action} label="Close" hideCancel className="tenant-editor-dialog audit-detail-drawer" close={()=>setSelected(null)} submit={event=>{event.preventDefault();setSelected(null)}}>
      <p>{auditTime(selected.at)} · {selected.actor} {selected.actorEmail} · {selected.tenant}</p>
      {scope === 'tenant-detail' && <dl className="tenant-facts">
        <div><dt>Timestamp</dt><dd>{auditTime(selected.at)}</dd></div>
        <div><dt>Actor</dt><dd>{selected.actor}{selected.actorEmail ? ' · ' + selected.actorEmail : ''}</dd></div>
        <div><dt>Category</dt><dd>{selected.category ?? '—'}</dd></div>
        <div><dt>Action</dt><dd>{selected.action}</dd></div>
        <div><dt>Result</dt><dd><TenantPill value={selected.result} /></dd></div>
        <div><dt>Entity</dt><dd>{selected.entity ?? selected.targetType ?? selected.invoiceNumber ?? selected.category ?? '—'}</dd></div>
        {selected.ip && <div><dt>IP address</dt><dd>{selected.ip}</dd></div>}
        {selected.userAgent && <div><dt>User agent</dt><dd>{selected.userAgent}</dd></div>}
      </dl>}
      <DataTable className="tenant-table" label="Changed fields" columns={[column('field','Field'),column('before','Before',row=>auditValue(row.before)),column('after','After',row=>auditValue(row.after))]} rows={selected.changes} emptyMessage="No fields changed." />
      <p>Reason · {selected.reason || '—'}</p>
      {selected.error && <p className="form-error">{selected.error}</p>}
      <p className="tenant-muted">Log ID {selected.id}</p><p className="tenant-muted">Audit logs cannot be edited or deleted.</p>
    </UserDialog>}
  </>
}
