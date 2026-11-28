import { useState } from 'react'
import DataTable from '../../components/DataTable.jsx'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { categories, referenceOptions, validateRecord } from './masterDataModel.js'

export const usedMessage = 'This record has been used on an invoice and cannot be deleted. You can deactivate it instead.'

export function MasterStatus({ status }) {
  return <span className={'tenant-status ' + (status === 'Active' ? 'active' : 'archived')}>{status}</span>
}

export function displayValue(field, value, data) {
  if (value == null || value === '') return '—'
  if (field.key === 'status') return <MasterStatus status={value} />
  if (field.key === 'rate') return value + '%'
  if (field.key === 'price') return new Intl.NumberFormat('en-AE', { style: 'currency', currency: 'AED' }).format(value)
  if (field.reference) return data[field.reference].find(({ code }) => code === value)?.name ?? value
  return value
}

export function MasterRecordForm({ category, record, data, close, save }) {
  const [errors, setErrors] = useState([])
  const config = categories[category]
  function submit(event) {
    event.preventDefault()
    const result = validateRecord(category, Object.fromEntries(new FormData(event.currentTarget)), data, record)
    if (result.errors.length) setErrors(result.errors)
    else {
      const issues = save(result.values)
      if (issues?.length) setErrors(issues)
    }
  }

  return <UserDialog className="master-record-dialog" title={(record ? 'Edit ' : 'Add ') + config.singular} label={record ? 'Save Changes' : 'Add Record'} close={close} submit={submit} busy={false}>
    <div className="master-form-grid">
      {config.fields.map((field) => {
        const { key, label, optional, number, integer, max, long, pattern, reference } = field
        const options = field.options?.map((value) => [value, value]) ?? (reference && referenceOptions(field, data, record?.[key]).map(({ code, name }) => [code, name]))
        const value = record?.[key] ?? (key === 'status' ? 'Active' : '')
        return <label key={key} className={long ? 'master-field-wide' : undefined}>{label}
          {options ? <select name={key} defaultValue={value} required={!optional}><option value="">{optional ? 'None' : 'Select ' + label.toLowerCase()}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
            : long ? <textarea name={key} defaultValue={value} rows={2} maxLength={500} required={!optional} />
            : <input name={key} defaultValue={value} required={!optional} type={number ? 'number' : 'text'} min={number ? 0 : undefined} max={max} step={number ? integer ? 1 : 'any' : undefined} pattern={pattern} maxLength={120} />}
        </label>
      })}
    </div>
    {errors.length > 0 && <ul className="form-error" role="alert">{errors.map(([field, message]) => <li key={field}>{field}: {message}</li>)}</ul>}
  </UserDialog>
}

function CodeListVersions({ record }) {
  const [version, setVersion] = useState('current')
  const release = version === 'current' ? record : record.history[Number(version)]
  return <section className="master-code-detail">
    <div className="role-detail-header">
      <div><h3>Reference codes</h3><p className="tenant-muted">Demonstration versions and codes.</p></div>
      {record.history.length > 0 && <label>Version history<select value={version} onChange={(event) => setVersion(event.target.value)}>
        <option value="current">{record.version} (current)</option>
        {record.history.map((item, index) => <option key={item.version + ':' + index} value={index}>{item.version} · {item.updated}</option>)}
      </select></label>}
    </div>
    <DataTable className="tenant-table" label="Reference codes" rows={release.records} columns={[
      { id: 'code', label: 'Code' }, { id: 'name', label: 'Display name' }, { id: 'description', label: 'Description' },
      { id: 'version', label: 'Version' }, { id: 'status', label: 'Status', render: (row) => <MasterStatus status={row.status} /> },
    ]} emptyMessage="No reference codes in this version." />
  </section>
}

export function MasterRecordDetails({ category, record, data, close, edit }) {
  const fields = [...categories[category].fields, ...(category === 'codes' ? [{ key: 'updated', label: 'Last updated' }] : [])]
  return <UserDialog className="master-record-dialog" title={record.name} busy={false} label="Edit Record" close={close} submit={(event) => { event.preventDefault(); edit() }}>
    <dl className="tenant-facts">{fields.map((field) => <div key={field.key}><dt>{field.label}</dt><dd>{displayValue(field, record[field.key], data)}</dd></div>)}</dl>
    {record.used && <p className="tenant-muted">{usedMessage}</p>}
    {category === 'codes' && <CodeListVersions record={record} />}
  </UserDialog>
}
