import { useEffect, useRef, useState } from 'react'
import { Copy, Download, Eye, Pencil, Trash2 } from 'lucide-react'
import DataTable from '../../components/DataTable.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import TenantPill from './TenantPill.jsx'
import { formatTenantDate } from './model.js'

export function DetailCard({ title, action, children }) {
  return <section className="panel tenant-detail-card"><header><h2>{title}</h2>{action}</header>{children}</section>
}
export function DetailFacts({ values }) {
  return <dl className="tenant-detail-facts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === '' ? '—' : value ?? '—'}</dd></div>)}</dl>
}
export function CopyValue({ value, label }) {
  const [notice, setNotice] = useState('')
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!value) return '—'
  async function copy() {
    try { await navigator.clipboard.writeText(value); setNotice('Copied') }
    catch { setNotice('Copy unavailable') }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(''), 2000)
  }
  return <span className="tenant-detail-copy">{value}<button type="button" className="tenant-row-action" onClick={copy} aria-label={'Copy ' + label}><Copy size={14} aria-hidden="true" /></button>{notice && <span role="status">{notice}</span>}</span>
}

const count = new Intl.NumberFormat('en-AE')
export function UsageBar({ label, used, limit }) {
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return <p className="tenant-muted">{label} · No recorded usage</p>
  const percent = Math.round(used / limit * 100)
  return <div className="tenant-detail-meter" data-level={used > limit ? 'over' : used / limit >= .8 ? 'near' : 'normal'}>
    <div><span>{label}</span><strong>{count.format(used)} / {count.format(limit)} · {percent}%</strong></div>
    <progress aria-label={label} max={limit} value={Math.min(used, limit)} />
  </div>
}

const column = (id, label, render) => ({ id, label, render })
const names = { branches: 'Branch', documents: 'Document', certificates: 'Certificate' }
function expiryStatus(row) {
  const expires = Date.parse(row.expiresAt ?? row.expires ?? row.expiry)
  if (!Number.isFinite(expires)) return row.status
  const remaining = expires - Date.now()
  return remaining < 0 ? 'Expired' : remaining <= 30 * 86_400_000 ? 'Expiring soon' : row.status
}
export function TenantRecordTable({ kind, rows, add, edit, remove }) {
  const [record, setRecord] = useState(null)
  const name = names[kind]
  const expiry = row => formatTenantDate(row.expiresAt ?? row.expires ?? row.expiry)
  const download = row => typeof row.downloadUrl === 'string' && /^(https:\/\/|\/(?!\/))/.test(row.downloadUrl) ? row.downloadUrl : null
  const rowName = row => row.name ?? row.number ?? row.type
  const fields = kind === 'branches' ? [
    column('name', 'Branch name', rowName), column('address', 'Address', row => row.address ?? row.location ?? '—'),
    column('licence', 'Trade licence', row => row.licence ?? row.tradeLicence ?? '—'),
  ] : [column('name', kind === 'certificates' ? 'Certificate name' : 'Document', rowName), column('type', 'Type', row => row.type ?? '—'),
    kind === 'certificates' ? column('issuer', 'Issuer', row => row.issuer ?? '—') : column('uploaded', 'Uploaded', row => formatTenantDate(row.uploadedAt ?? row.uploaded)),
    column('expiry', 'Expiry', expiry),
    ...(kind === 'certificates' ? [column('status', 'Status', row => <TenantPill value={expiryStatus(row)} />)] : []),
  ]
  const addLabel = kind === 'branches' ? 'Add Branch' : 'Upload ' + name
  return <>
    <DetailCard title={kind[0].toUpperCase() + kind.slice(1)} action={add && <button className="tenant-primary" type="button" onClick={add}>{kind === 'certificates' ? 'Upload' : addLabel}</button>}>
      <DataTable label={kind} className="tenant-table" rows={rows} rowKey={(row, index) => row.id ?? row.uuid ?? index} columns={[
        ...fields, { ...column('actions', 'Actions', row => <div className="tenant-actions">
          <button className="tenant-row-action" type="button" aria-label={'View ' + rowName(row)} onClick={() => setRecord(row)}><Eye size={16} aria-hidden="true" /></button>
          {edit && <button className="tenant-row-action" type="button" title="Edit" aria-label={'Edit ' + rowName(row)} onClick={() => edit(row)}><Pencil size={16} aria-hidden="true" /></button>}
          {remove && <button className="tenant-row-action tenant-detail-delete" type="button" title="Delete" aria-label={'Delete ' + rowName(row)} onClick={() => remove(row)}><Trash2 size={16} aria-hidden="true" /></button>}
          {kind !== 'branches' && download(row) && <a className="tenant-row-action" href={download(row)} download aria-label={'Download ' + rowName(row)}><Download size={16} aria-hidden="true" /></a>}
        </div>), className: 'tenant-detail-action-cell' },
      ]} emptyMessage={<div className="tenant-detail-empty"><p>No {kind} yet.</p>{add && <button type="button" className="tenant-secondary" onClick={add}>{addLabel}</button>}</div>} />
    </DetailCard>
    {record && <UserDialog title={rowName(record)} label="Close" hideCancel showClose close={() => setRecord(null)} submit={event => { event.preventDefault(); setRecord(null) }}>
      <DetailFacts values={fields.map(field => [field.label, field.render(record)])} />
      {kind !== 'branches' && !download(record) && <p className="tenant-muted">File download is unavailable for this record.</p>}
    </UserDialog>}
  </>
}

