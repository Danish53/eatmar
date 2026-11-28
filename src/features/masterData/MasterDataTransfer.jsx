import { useState } from 'react'
import DataTable from '../../components/DataTable.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { categories, saveMasterRecord, validateRecord } from './masterDataModel.js'
import { downloadMasterFile, readMasterFile } from './masterDataFiles.js'

const errorColumns = [
  { id: 'row', label: 'Row number' }, { id: 'field', label: 'Record / Field' },
  { id: 'message', label: 'Error message' }, { id: 'status', label: 'Import status', render: () => 'Failed' },
]

function analyze(rows, category, data) {
  const fields = categories[category].fields
  const headers = rows[0].map((value) => value.trim().toLowerCase())
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) throw new Error('The file contains duplicate column headers.')
  const indexes = fields.map(({ key, label }) => {
    const keyIndex = headers.indexOf(key.toLowerCase())
    return keyIndex >= 0 ? keyIndex : headers.indexOf(label.toLowerCase())
  })
  const missing = fields.filter((field, index) => !field.optional && indexes[index] < 0)
  if (missing.length) throw new Error('Missing required columns: ' + missing.map(({ label }) => label).join(', ') + '.')
  const accepted = []
  const errors = []
  let total = 0
  let failed = 0
  const records = [...data[category]]
  for (let index = 1; index < rows.length; index++) {
    const row = rows[index]
    if (!row.some((cell) => cell.trim())) continue
    total++
    const input = Object.fromEntries(fields.map(({ key }, position) => [key, row[indexes[position]]]))
    const result = validateRecord(category, input, { ...data, [category]: records })
    if (result.errors.length) {
      failed++
      result.errors.forEach(([field, message], item) => errors.push({ id: index + ':' + item, row: index + 1, field, message }))
    } else {
      const record = saveMasterRecord(category, result.values)
      records.push(record)
      accepted.push(record)
    }
  }
  return { total, failed, accepted, errors }
}

export default function MasterDataTransfer({ mode, initialCategory, data, close, apply }) {
  const [category, setCategory] = useState(initialCategory)
  const [format, setFormat] = useState('csv')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const importing = mode === 'import'
  const fields = categories[category].fields
  const headers = fields.map(({ key }) => key)

  async function selectFile(event) {
    const selected = event.target.files[0]
    setFile(selected ?? null)
    setPreview(null)
    setError('')
    if (!selected) return
    setBusy(true)
    try {
      const result = analyze(await readMasterFile(selected), category, data)
      setPreview(result)
      if (!result.total) setError('No data rows were found.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    if (done) return close()
    if (!importing) {
      downloadMasterFile('master-data-' + category, format, [headers, ...data[category].map((record) => fields.map(({ key }) => record[key]))])
      setDone(true)
    } else if (preview?.accepted.length) {
      apply(category, preview.accepted)
      setDone(true)
    }
  }

  return <UserDialog className="master-transfer-dialog" title={importing ? 'Import Master Data' : 'Export Master Data'} close={close} submit={submit} busy={busy} error={error}
    label={done ? 'Done' : importing ? 'Import Valid Rows' : 'Download Export'} submitDisabled={importing && !done && !preview?.accepted.length}>
    {!done && <>
      <label>Category<select value={category} onChange={(event) => { setCategory(event.target.value); setFile(null); setPreview(null); setError('') }}>{Object.entries(categories).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select></label>
      {importing ? <>
        <label>Upload file<input key={category} type="file" accept=".csv,.xml" onChange={selectFile} /></label>
        <p className="tenant-muted">Supported formats: CSV and Excel XML Spreadsheet (.xml). Maximum 2 MB and 1,000 data rows.</p>
        <button type="button" className="tenant-link-button" onClick={() => downloadMasterFile(category + '-template', 'csv', [headers])}>Download CSV template</button>
        {file && <p className="tenant-muted">{file.name} · {Math.max(1, Math.ceil(file.size / 1024))} KB</p>}
      </> : <>
        <label>File format<select value={format} onChange={(event) => setFormat(event.target.value)}><option value="csv">CSV (.csv)</option><option value="excel">Excel XML Spreadsheet (.xml)</option></select></label>
        <p className="tenant-muted">Download {data[category].length} records from {categories[category].label}.</p>
      </>}
    </>}
    {!importing && done && <p role="status">Export generated for {categories[category].label}.</p>}
    {preview && <>
      <dl className="master-summary master-import-summary">
        <div><dt>Total rows</dt><dd>{preview.total}</dd></div>
        <div><dt>{done ? 'Imported' : 'Ready to import'}</dt><dd>{preview.accepted.length}</dd></div>
        <div><dt>Failed rows</dt><dd>{preview.failed}</dd></div>
      </dl>
      {!done && preview.accepted.length > 0 && <>
        <h3>Import preview</h3>
        {preview.accepted.length > 10 && <p className="tenant-muted">Showing the first 10 valid rows.</p>}
        <DataTable className="tenant-table" rows={preview.accepted.slice(0, 10)} columns={fields.map(({ key, label }) => ({ id: key, label }))} label="Import preview" />
      </>}
      {preview.errors.length > 0 && <>
        <h3>Import errors</h3>
        <DataTable className="tenant-table" rows={preview.errors} columns={errorColumns} label="Import errors" />
        <button type="button" className="tenant-link-button" onClick={() => downloadMasterFile(category + '-import-errors', 'csv', [['Row number', 'Record / Field', 'Error message', 'Import status'], ...preview.errors.map(({ row, field, message }) => [row, field, message, 'Failed'])])}>Download error report</button>
      </>}
    </>}
  </UserDialog>
}
