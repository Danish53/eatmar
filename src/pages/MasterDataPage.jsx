import { useState } from 'react'
import { ArrowDown, ArrowUp, Download, Plus, Search, Upload } from 'lucide-react'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { categories, sampleData, saveMasterRecord } from '../features/masterData/masterDataModel.js'
import { displayValue, MasterRecordDetails, MasterRecordForm, usedMessage } from '../features/masterData/MasterDataRecord.jsx'
import MasterDataTransfer from '../features/masterData/MasterDataTransfer.jsx'
import '../styles/masterData.css'

const pageSizes = [10, 20, 50]
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

function referenced(category, record, data) {
  return Object.entries(categories).some(([key, config]) => config.fields.some((field) =>
    field.reference === category && data[key].some((row) => row[field.key] === record.code)))
}

export default function MasterDataPage() {
  const [data, setData] = useState(sampleData)
  const [category, setCategory] = useState('partners')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [partnerType, setPartnerType] = useState('')
  const [sort, setSort] = useState({ key: 'name', direction: 1 })
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [modal, setModal] = useState(null)
  const [notice, setNotice] = useState('')
  const config = categories[category]
  const rows = data[category]
  const active = rows.filter((row) => row.status === 'Active').length
  const fields = category === 'codes' ? [...config.fields.slice(0, -1), { key: 'updated', label: 'Last updated' }, { key: 'count', label: 'Records' }, config.fields.at(-1)] : config.fields
  const search = query.trim().toLowerCase()
  const rawValue = (row, key) => key === 'count' ? row.records.length : row[key]
  const filtered = rows.filter((row) =>
    (!status || row.status === status) &&
    (category !== 'partners' || !partnerType || row.type === partnerType || row.type === 'Both') &&
    (!search || fields.some((field) => String(rawValue(row, field.key) ?? '').toLowerCase().includes(search) ||
      (field.reference && data[field.reference].some((option) => option.code === row[field.key] && option.name.toLowerCase().includes(search))))))
    .sort((left, right) => {
      const a = rawValue(left, sort.key)
      const b = rawValue(right, sort.key)
      return sort.direction * (typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(a ?? '', b ?? ''))
    })
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const currentPage = Math.min(page, pages)
  const visible = filtered.slice((currentPage - 1) * size, currentPage * size)

  function selectCategory(value) {
    setCategory(value)
    setQuery('')
    setStatus('')
    setPartnerType('')
    setPage(1)
    setSort({ key: 'name', direction: 1 })
    setNotice('')
  }

  function commit(values, record) {
    const next = saveMasterRecord(category, values, record)
    setData((current) => ({ ...current, [category]: record ? current[category].map((item) => item.id === record.id ? next : item) : [...current[category], next] }))
    setModal(null)
    setNotice(record ? next.name + ' updated.' : next.name + ' added.')
  }

  function save(values) {
    const record = modal.record
    if (record && record.code !== values.code && referenced(category, record, data)) return [['Code', 'This code is referenced by other master data records.']]
    if (record?.status === 'Active' && values.status === 'Inactive') setModal({ type: 'status', record, values })
    else commit(values, record)
  }

  function confirm(event) {
    event.preventDefault()
    const { type, record, values } = modal
    if (type === 'delete') {
      if (record.used || referenced(category, record, data)) return
      setData((current) => ({ ...current, [category]: current[category].filter(({ id }) => id !== record.id) }))
      setNotice(record.name + ' deleted.')
    } else {
      const next = values ? saveMasterRecord(category, values, record) : { ...record, status: record.status === 'Active' ? 'Inactive' : 'Active' }
      setData((current) => ({ ...current, [category]: current[category].map((item) => item.id === record.id ? next : item) }))
      setNotice(record.name + (next.status === 'Active' ? ' activated.' : ' deactivated.'))
    }
    setModal(null)
  }

  const columns = fields.map((field) => ({
    id: field.key,
    label: <button className="master-sort-button" type="button" aria-label={'Sort by ' + field.label + (sort.key === field.key ? (sort.direction === 1 ? ', ascending' : ', descending') : '')}
      onClick={() => { setSort({ key: field.key, direction: sort.key === field.key ? -sort.direction : 1 }); setPage(1) }}>
      {field.label}{sort.key === field.key && (sort.direction === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
    </button>,
    render: (row) => displayValue(field, rawValue(row, field.key), data),
  }))
  columns.push({
    id: 'actions', label: 'Actions', render: (row) => {
      const why = row.used ? usedMessage : referenced(category, row, data) ? 'This record is referenced by another entry. You can deactivate it instead.' : ''
      return <div className="master-row-actions">
        <button className="tenant-secondary" type="button" onClick={() => setModal({ type: 'view', record: row })}>View Details</button>
        <button className="tenant-secondary" type="button" onClick={() => setModal({ type: 'edit', record: row })}>Edit</button>
        <button className="tenant-secondary" type="button" onClick={() => setModal({ type: 'status', record: row })}>{row.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
        <span title={why || undefined}><button className="tenant-secondary master-delete" type="button" disabled={Boolean(why)} aria-label={why ? 'Delete unavailable. ' + why : 'Delete ' + row.name} onClick={() => setModal({ type: 'delete', record: row })}>Delete</button></span>
      </div>
    },
  })
  const closing = () => setModal(null)
  const deactivating = modal?.record?.status === 'Active'

  return <div className="tenants-view master-data-view">
    <header className="page-heading">
      <div><h1>Master Data</h1><p>Manage shared reference data used across invoices.</p></div>
      <div className="tenant-actions">
        <button type="button" className="tenant-secondary" onClick={() => setModal({ type: 'import' })}><Upload size={15} aria-hidden="true" /> Import</button>
        <button type="button" className="tenant-secondary" onClick={() => setModal({ type: 'export' })}><Download size={15} aria-hidden="true" /> Export</button>
        <button type="button" className="tenant-primary" onClick={() => setModal({ type: 'edit' })}><Plus size={15} aria-hidden="true" /> Add New <span className="master-add-category">{config.singular}</span></button>
      </div>
    </header>
    <p className="master-data-note">Sample records · Changes stay in this page until you leave or reload.</p>
    <dl className="master-summary master-category-summary" aria-label={config.label + " record counts"}>
      <div><dt>Total records</dt><dd>{rows.length}</dd></div>
      <div className="master-summary-active"><dt>Active records</dt><dd>{active}</dd></div>
      <div className="master-summary-inactive"><dt>Inactive records</dt><dd>{rows.length - active}</dd></div>
    </dl>
    {notice && <p className="company-success" role="status">{notice}</p>}
    <section className="panel master-data-panel" aria-label={config.label}>
      <nav className="tenant-detail-tabs master-data-tabs" aria-label="Master data categories">
        {Object.entries(categories).map(([key, { label }]) => <button type="button" key={key} aria-current={category === key ? 'page' : undefined} onClick={() => selectCategory(key)}>{label}</button>)}
      </nav>
      <div className="master-data-body">
        <div className="master-toolbar">
          {category === 'partners' && <div className="company-view-switch" role="group" aria-label="Partner type">
            {[['', 'All'], ['Customer', 'Customers'], ['Supplier', 'Suppliers']].map(([key, label]) => <button key={key} type="button" aria-pressed={partnerType === key} onClick={() => { setPartnerType(key); setPage(1) }}>{label}</button>)}
          </div>}
          <label className="tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label={'Search ' + config.label} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search records" /></label>
          <label className="master-status-filter">Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select></label>
        </div>
        {rows.some(({ used }) => used) && <p className="master-retention-note">{usedMessage}</p>}
        <DataTable className="tenant-table master-table" label={config.label + ' records'} rows={visible} columns={columns} emptyMessage="No records match the current filters." />
        <footer className="tenant-pagination master-pagination">
          <div>{filtered.length} records · Page {currentPage} of {pages}</div>
          <div className="tenant-actions"><label>Rows <select aria-label="Rows per page" value={size} onChange={(event) => { setSize(Number(event.target.value)); setPage(1) }}>{pageSizes.map((value) => <option key={value}>{value}</option>)}</select></label>
            <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
            <button type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</button>
          </div>
        </footer>
      </div>
    </section>
    {modal?.type === 'edit' && <MasterRecordForm category={category} record={modal.record} data={data} close={closing} save={save} />}
    {modal?.type === 'view' && <MasterRecordDetails category={category} record={modal.record} data={data} close={closing} edit={() => setModal({ type: 'edit', record: modal.record })} />}
    {['status', 'delete'].includes(modal?.type) && <UserDialog title={modal.type === 'delete' ? 'Delete Record' : deactivating ? 'Deactivate Record' : 'Activate Record'} label={modal.type === 'delete' ? 'Delete Record' : deactivating ? 'Deactivate' : 'Activate'} close={closing} submit={confirm} busy={false}>
      <p><strong>{modal.record.name}</strong></p>
      <p className="status-warning">{modal.type === 'delete' ? 'This record will be removed from the current master data list.' : deactivating ? 'This record will remain visible as Inactive and will be unavailable for new selections.' : 'This record will be available for new selections.'}</p>
    </UserDialog>}
    {['import', 'export'].includes(modal?.type) && <MasterDataTransfer mode={modal.type} initialCategory={category} data={data} close={closing} apply={(target, records) => {
      setData((current) => ({ ...current, [target]: [...current[target], ...records] }))
      selectCategory(target)
      setNotice(records.length + ' records imported into ' + categories[target].label + '.')
    }} />}
  </div>
}
