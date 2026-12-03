import { useState } from 'react'
import { ArrowLeft, CircleAlert, CircleCheck, Clock, Eye, Files, Landmark, Search, Send } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import { tenantPageSizes } from '../features/tenants/model.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview, resourceRows, tenantApi, tenantIdOf, tenantsApi, useTenantResource } from '../features/tenants/tenantFlowData.js'
import { readManagedAccount } from '../features/users/api.js'
import InvoiceEvidencePage from '../features/invoices/InvoiceEvidencePage.jsx'
import { canInspect, datePart, ftaIncomplete, invoiceBase, invoiceDetailsPath, invoiceId, invoiceMetrics, normalizeInvoice, normalized, text } from '../features/invoices/invoiceMonitoring.js'
import { previewInvoiceRows, retryFtaReporting, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { tddEvidence, tddHelp, tddStatuses } from '../features/invoices/ftaModel.js'
import TenantPill from '../features/tenants/TenantPill.jsx'
import '../styles/tenantDirectory.css'
import '../styles/invoiceManagement.css'

const icons = [Files, Send, CircleCheck, CircleAlert, Clock, Landmark]
const scopes = [['legalEntityId','Legal entity'],['parentId','Parent company'],['entityType','Entity type'],['branchId','Branch']]
const documentFilters = [['supplier','Supplier'],['buyer','Buyer'],['invoiceType','Invoice type'],['currency','Currency']]
const dash = '—'
const recordKey = row => JSON.stringify([row.tenantId ?? null,row.id])
const amount = (row) => row.gross == null ? dash : [row.gross,row.currency].filter(Boolean).join(' ')

export default function InvoiceManagementPage() {
  const [params,setParams] = useSearchParams()
  const direction = params.get('direction')==='AP'?'AP':'AR'
  return <InvoiceDirectory key={direction} {...{ direction,params,setParams }} />
}

function InvoiceDirectory({ direction,params,setParams }) {
  const { invoiceRecordId } = useParams()
  const { state } = useLocation()
  const [revision,refresh] = useState(0)
  const retries = useReportingRetries()
  const local = useLocalTenants()
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const canOpen = value => canInspect(account,preview,value==='AR'?'invoices:view-sent':'invoices:view-received')
  const allowed = canOpen(direction)
  const sent = direction==='AR'
  const title = sent?'AR Invoices':'AP Invoices'
  const tenantId = params.get('tenant') ?? ''
  const tenantSearch = params.get('tenantSearch') ?? ''
  const directory = useTenantResource(!invoiceRecordId && !preview && allowed && account?.permissions?.includes('tenants:view') ? tenantsApi+'?'+new URLSearchParams({search:tenantSearch,page:'1',limit:'50'}) : null,revision)
  const history = useTenantResource(!preview && allowed && tenantId ? tenantApi(tenantId)+'/invoices?direction='+direction : null,revision)
  const tenants = preview ? local : resourceRows(directory.data)
  const owner = tenants.find(row=>tenantIdOf(row)===tenantId)
  const rows = preview ? previewInvoiceRows(local,direction,tenantId,retries) : resourceRows(history.data)
    .filter(row=>(!row.direction || row.direction===direction) && (!row.tenantId || row.tenantId===tenantId) && !row.sample && !row.demo)
    .map(row=>normalizeInvoice(row,direction,owner ?? {id:tenantId})).filter(invoiceId)
  const error = history.error ?? directory.error
  const loading = !preview && Boolean(tenantId && !history.data && !history.error)
  const fallbackBack = invoiceBase+'?'+new URLSearchParams({direction,...(tenantId ? {tenant:tenantId} : {})})
  const listOrigin = typeof state?.listUrl === 'string' ? state.listUrl : ''
  const fromTenant = listOrigin.startsWith('/super-admin/tenants/' + encodeURIComponent(tenantId) + '?')
  const fromFta = listOrigin.startsWith('/operations/fta-reporting?')
  const back = listOrigin.startsWith(invoiceBase+'?') || fromTenant || fromFta ? listOrigin : fallbackBack
  const retry = async (row, reason) => {
    const message = await retryFtaReporting(row, reason, preview)
    refresh(value => value + 1)
    return message
  }
  if (invoiceRecordId) {
    const row = rows.find(item=>String(item.id)===invoiceRecordId && (item.tenantId ?? '')===tenantId)
    if (allowed && !loading && !error && row) return <InvoiceEvidencePage key={row.id} {...{row,back,params,setParams,account,retry}} preview={preview} />
    return <div className="tenants-view tenant-record"><Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" /> Back to {direction} invoices</Link>
      <PageState type={loading?'loading':'error'} message={loading?'Loading invoice…':!allowed || error?.status===403 || error?.status===401?'Invoice access is restricted.':error?'Invoice data is unavailable.':'Invoice not found in the selected tenant and direction.'}
        retry={error && ![401,403].includes(error.status) ? ()=>refresh(value=>value+1) : undefined} />
    </div>
  }

  const valueOf = (row,key) => key==='supplier' || key==='buyer' ? row[key]?.name : row[key]
  const statusFilters = [
    ...(!sent ? [['validation','Validation status']] : []),
    ['exchange','Exchange status'], ['reporting','FTA reporting'],
    ...(!sent ? [['erp','ERP delivery']] : []),
  ]
  const filterKeys = ['source', ...[...scopes,...documentFilters,...statusFilters].map(([id])=>id)]
  const query = normalized(params.get('search'))
  const invalidDates = [['from','to'],['dueFrom','dueTo']].some(([start,end])=>params.get(start) && params.get(end) && params.get(start)>params.get(end))
  const inRange = (date,start,end) => {
    const from = params.get(start), to = params.get(end), day = datePart(date)
    return (!from&&!to) || Boolean(day && (!from || day>=from) && (!to || day<=to))
  }
  const selectedFilter = key => params.get(key) ?? (key==='exchange' ? params.get('status') ?? '' : '')
  const sort = params.get('sort')
  const matches = rows.filter(row=>!invalidDates && filterKeys.every(key=>!selectedFilter(key)||text(valueOf(row,key))===selectedFilter(key))
    && inRange(row.issued,'from','to') && inRange(row.due,'dueFrom','dueTo')
    && (!query || [row.id,row.number,row.tenant,row.supplier.name,row.buyer.name].some(value=>normalized(value).includes(query))))
    .sort((a,b)=>sort==='number' ? text(a.number).localeCompare(text(b.number),undefined,{numeric:true}) : (sort==='oldest'?1:-1)*text(a.issued).localeCompare(text(b.issued)))
  const limit = tenantPageSizes.includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 10
  const pages = Math.max(1,Math.ceil(matches.length/limit))
  const page = Math.min(pages,Math.max(1,Math.floor(Number(params.get('page')))||1))
  const listUrl = invoiceBase+'?'+params

  function change(key,value) {
    const next = new URLSearchParams(params)
    if(key!=='page') next.delete('page')
    if(key==='tenant'||key==='exchange') next.delete('status')
    if(key==='tenant') filterKeys.forEach(filter=>next.delete(filter))
    if(value) next.set(key,value)
    else next.delete(key)
    setParams(next,{replace:['search','tenantSearch'].includes(key)})
  }
  const field = (key,label) => {
    const options = key === 'reporting' ? new Map([...tddStatuses.slice(1), tddStatuses[0]].map(status => [status,status])) : new Map(rows.flatMap(row=>{
      const value = valueOf(row,key)
      if(!value) return []
      const name = key==='legalEntityId'?row.legalEntity:key==='parentId'?tenants.find(tenant=>tenantIdOf(tenant)===value)?.name:key==='branchId'?row.branch:value
      return [[value,name || value]]
    }))
    return <label key={key}>{label}<select value={selectedFilter(key)} onChange={event=>change(key,event.target.value)}><option value="">All</option>
      {(key === 'reporting' ? [...options] : [...options].sort((a,b)=>String(a[1]).localeCompare(String(b[1])))).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>
  }
  const dateField = (key,label) => <label>{label}<input type="date" value={params.get(key)??''} onChange={event=>change(key,event.target.value)} /></label>
  const details = (row) => ({ to:invoiceDetailsPath(row), state:{listUrl} })
  const col = (id,label,render) => ({id,label,render:render ?? (row=>row[id] ?? dash)})
  const columns = [
    col('number','Invoice',row=> <div>{row.number ? <Link {...details(row)}>{row.number}</Link> : dash}{row.demo && <small>Demo</small>}</div>),
    col('tenant','Tenant'),
    col('issued','Date',row=>datePart(row.issued)||dash),
    col('buyer','Buyer',row=>row.buyer?.name ?? dash),
    col('amount','Amount',amount),
    col('paid','Paid',row=>row.paymentStatus ?? (row.paid === true ? 'Yes' : row.paid === false ? 'No' : dash)),
    col('exchange','Peppol status',row=><TenantPill value={row.exchange} />),
    col('reporting','FTA reporting',row=><div className="invoice-state-cell"><TenantPill value={row.reporting} />
      {row.reporting==='Rejected' && <small>{tddEvidence(row).error}</small>}
      {row.reporting==='Not reported' && <small>{tddHelp['Not reported']}</small>}
      {ftaIncomplete(row) && <small>Invoice incomplete — FTA reporting pending</small>}</div>),
    col('actions','Actions',row=><Link {...details(row)} className="tenant-row-action invoice-view-action" aria-label={'View details for ' + (row.number ?? row.id)} title="View invoice details"><Eye size={16} aria-hidden="true" /></Link>),
  ]
  return <div className="tenants-view tenant-directory super-tenants invoice-monitoring">
    <PageHeader title={title} description={sent?'Outgoing invoices issued by tenants':'Incoming invoices received by tenants'} />
    {allowed && !loading && !error && (preview||tenantId) && <dl className="phase-tenant-kpis" aria-label={title+' summary for selected tenant scope'}>{invoiceMetrics(rows,sent).map(([label,value],index)=>{
      const Icon=icons[index % icons.length]
      return <div className="panel" key={label}><dt><Icon size={14} aria-hidden="true" />{label}</dt><dd>{value ?? <span className="invoice-kpi-unavailable">Unavailable</span>}</dd></div>
    })}</dl>}
    <section className="panel tenant-list-panel">
      <div className="phase-tenant-toolbar">
        <div className="tenant-detail-tabs super-tenant-tabs invoice-tabs invoice-direction-tabs" role="group" aria-label="Invoice direction">{['AR','AP'].filter(canOpen).map(value=>
          <button key={value} type="button" aria-current={value===direction?'page':undefined} onClick={()=>{if(value!==direction)setParams({direction:value,...(tenantId?{tenant:tenantId}:{})})}}>{value}</button>)}</div>
        {allowed&&<label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search invoices" placeholder="Invoice number, ID or company" value={params.get('search')??''} onChange={event=>change('search',event.target.value)} /></label>}
      </div>
      {!allowed?<PageState type="error" message="You do not have access to these invoices." />:<>
        <div className="tenant-filters phase-tenant-filters invoice-visible-filters">
          {!preview&&<label>Find tenant<input type="search" value={tenantSearch} onChange={event=>change('tenantSearch',event.target.value)} /></label>}
          <label>Tenant<select value={tenantId} onChange={event=>change('tenant',event.target.value)}><option value="">{preview?'All tenants':'Select tenant'}</option>
            {tenantId&&!owner&&<option value={tenantId}>{tenantId}</option>}
            {tenants.map(row=><option key={tenantIdOf(row)} value={tenantIdOf(row)}>{row.name}</option>)}
          </select></label>
          {field('source','Source')}
          {statusFilters.map(([key,label])=>field(key,label))}
          {scopes.map(([key,label])=>field(key,label))}
          {documentFilters.map(([key,label])=>field(key,label))}
          {dateField('from','Issued from')}{dateField('to','Issued to')}
          {dateField('dueFrom','Due from')}{dateField('dueTo','Due to')}
          <label>Sort by<select value={sort??''} onChange={event=>change('sort',event.target.value)}><option value="">Newest first</option><option value="oldest">Oldest first</option><option value="number">Invoice number</option></select></label>
          <button type="button" className="tenant-secondary" onClick={()=>setParams({direction,...(!preview&&tenantId?{tenant:tenantId}:{})})}>Clear filters</button>
        </div>
        {invalidDates&&<p className="form-error" role="alert">Date ranges must start on or before their end date.</p>}
        {loading?<PageState type="loading" message="Loading invoices…" />:error?<PageState type="error" message={[401,403].includes(error.status)?'Invoice access is restricted.':'Invoice data is unavailable.'} retry={()=>refresh(value=>value+1)} />:
          <DataTable label={title} className="tenant-table invoice-monitoring-table" columns={columns} rows={matches.slice((page-1)*limit,page*limit)} rowKey={recordKey}
            emptyMessage={!preview&&!tenantId?'Select a tenant to view invoice history.':rows.length?'No invoices match your filters.':'No invoices available.'} />}
        {!loading&&!error&&<footer className="tenant-pagination"><div className="tenant-page-summary"><span>{matches.length} invoices · Page {page} of {pages}</span>
          <label>Rows <select aria-label="Rows per page" value={limit} onChange={event=>change('limit',event.target.value)}>{tenantPageSizes.map(size=><option key={size}>{size}</option>)}</select></label></div>
          <div className="tenant-page-controls"><button type="button" disabled={page<=1} onClick={()=>change('page',page-1)}>Previous</button><button type="button" disabled={page>=pages} onClick={()=>change('page',page+1)}>Next</button></div>
        </footer>}
      </>}
    </section>
  </div>
}
