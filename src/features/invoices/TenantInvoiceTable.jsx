import { Eye } from 'lucide-react'
import { Link } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { money } from '../billing/commercialModel.js'
import { formatTenantDate } from '../tenants/model.js'
import TenantPill from '../tenants/TenantPill.jsx'
import { ftaIncomplete, invoiceDetailsPath, invoiceId } from './invoiceMonitoring.js'
import { tddEvidence } from './ftaModel.js'

export default function TenantInvoiceTable({ label, rows, listUrl, viewAction = false, emptyMessage = 'No records yet' }) {
  return <DataTable className="tenant-table phase-tenant-table" label={label} rows={rows}
    rowKey={row => [row.tenantId, invoiceId(row)].join(':')} emptyMessage={emptyMessage} columns={[
      { id: 'number', label: 'Invoice', render: row => <Link to={invoiceDetailsPath(row)} state={listUrl ? { listUrl } : undefined}>{row.number ?? invoiceId(row)}</Link> },
      { id: 'direction', label: 'Direction' }, { id: 'invoiceType', label: 'Type', render: row => row.invoiceType ?? '—' },
      { id: 'gross', label: 'Amount', render: row => row.gross == null ? '—' : money(row.gross, row.currency) },
      { id: 'tax', label: 'Tax', render: row => row.tax == null ? '—' : money(row.tax, row.currency) },
      { id: 'exchange', label: 'Status', render: row => <TenantPill value={row.exchange} /> },
      { id: 'reporting', label: 'FTA', render: row => <div className="super-tenant-invoice-status">
        <TenantPill value={row.reporting} />
        {row.reporting === 'Rejected' && <small>{tddEvidence(row).error}</small>}
        {ftaIncomplete(row) && <small>Invoice incomplete — FTA reporting pending</small>}
      </div> },
      { id: 'issued', label: 'Issued', render: row => formatTenantDate(row.issuedAt ?? row.issued) },
      ...(viewAction ? [{ id: 'actions', label: 'Actions', className: 'tenant-detail-action-cell', render: row => <Link className="tenant-row-action" to={invoiceDetailsPath(row)} state={listUrl ? { listUrl } : undefined} aria-label={'View invoice ' + (row.number ?? invoiceId(row))}><Eye size={15} aria-hidden="true" /></Link> }] : []),
    ]} />
}

