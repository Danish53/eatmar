import { Link } from 'react-router-dom'
import { AccessSearch } from '../users/AccessControls.jsx'
import { billingMonth } from './commercialFixtures.js'
import { billingUrl, monthlyRate, record, subscriptionTargets } from './commercialModel.js'
import PlanEntitlements from './PlanEntitlements.jsx'
import TenantPill from '../tenants/TenantPill.jsx'
import { tenantDisplayId } from '../tenants/tenantInvitation.js'
import { AccountLink, amount, balance, BillingCard, BillingTable, billingDate, col, count, cycleUnit, dateCol, freeRule, invoiceLink,
  invoiceStatus, moneyCol, monthDate, paidDate, paymentLink, paymentMethod, paymentStatus, periodChoices, periodMatches, planLink,
  statusCol, subscriptionLink, tenantLink, usageHistory, View, viewCol } from './BillingPresentation.jsx'

const planStatuses = ['Active', 'Inactive']
const invoiceStatuses = ['Paid', 'Pending', 'Overdue']
const subscriptionStatuses = ['Active', 'Past due', 'Suspended', 'Cancelled']
const sorts = [['popular','Most popular first'], ['newest','Newest first'], ['low','Price: Low to High'], ['high','Price: High to Low']]
const searchMatch = (q, ...values) => !q || values.some(value => String(value ?? '').toLowerCase().includes(q))
const choicePairs = options => options.map(value => [value, value])
const monthUsageUrl = row => billingUrl('billing-usage', row.entityId, { section: 'usage', period: row.month })
const newest = key => (a,b) => String(b[key] ?? '').localeCompare(String(a[key] ?? ''))

function Select({ label, value, options, change, blank }) {
  return <label>{label}<select value={value} onChange={event => change(event.target.value)}>{blank && <option value="">{blank}</option>}
    {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
}

function Filters({ query, change, clear, children, placeholder }) {
  return <div className="tenant-filters phase-tenant-filters billing-filter-row">
    <AccessSearch label={placeholder} value={query} change={q => change('q', q)} />
    {children}
    <button type="button" className="tenant-link-button billing-clear" onClick={clear}>Clear all</button>
  </div>
}

function EmptyInvoices({ hasRecords }) {
  return <div className="billing-empty">{hasRecords ? 'No invoices match these filters.' : <><strong>No billing invoices yet.</strong><span>ASP invoices appear here once a tenant buys a plan.</span></>}</div>
}

function queryControls(params, setParams, kind) {
  const get = (name, fallback = '') => params.get(name) ?? fallback
  const change = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'q' })
  }
  const clear = () => setParams(kind ? { section: kind, ...(kind === 'usage' ? { period:'all' } : {}) } : {})
  return { get, change, clear }
}

export function BillingOverview({ data, params, setParams }) {
  const { get, change, clear } = queryControls(params, setParams)
  const q = get('q').trim().toLowerCase()
  const state = get('status')
  const period = get('period','all')
  const invoices = [...data.invoices].sort(newest('issued'))
  const active = data.subscriptions.filter(row => row.status === 'Active')
  const mrr = active.reduce((sum, row) => sum + monthlyRate(row, record(data.plans, row.planId)), 0)
  const pending = invoices.filter(row => invoiceStatus(row) === 'Pending')
  const overdue = invoices.filter(row => invoiceStatus(row) === 'Overdue')
  const outstanding = rows => rows.reduce((sum,row) => sum + balance(data,row), 0)
  const invoiceCount = rows => count(rows.length) + (rows.length === 1 ? ' invoice' : ' invoices')
  const stats = [
    ['Total revenue (this month)', amount(mrr), 'Monthly recurring revenue', { period:'current' }],
    ['Outstanding', amount(outstanding(pending)), invoiceCount(pending), { status:'Pending' }],
    ['Overdue', amount(outstanding(overdue)), invoiceCount(overdue), { status:'Overdue' }],
  ]
  const rows = invoices.filter(row => (!state || invoiceStatus(row) === state) && periodMatches(row.issued, period)
    && searchMatch(q, row.number, record(data.accounts, row.accountId)?.name))
  return <>
    <div className="billing-summary-grid" aria-label="Billing summary">
      {stats.map(([label, value, detail, filters]) => <button className="panel" type="button" key={label} onClick={() => setParams(filters)} aria-pressed={Object.entries(filters).every(([key, value]) => get(key) === value)}>
        <span>{label}</span><strong>{value}</strong><small>{detail}</small>
      </button>)}
      <Link className="panel" to={billingUrl('billing-subscriptions', undefined, { status: 'Active' })}>
        <span>Active subscriptions</span><strong>{count(active.length)}</strong><small>View subscriptions</small>
      </Link>
    </div>
    <section className="panel tenant-list-panel">
      <Filters query={get('q')} change={change} clear={clear} placeholder="Search invoice or billing account">
        <Select label="Status" value={state} options={choicePairs(invoiceStatuses)} change={value => change('status',value)} blank="All" />
        <Select label="Period" value={period} options={periodChoices} change={value => change('period',value)} />
      </Filters>
      <p className="billing-result" role="status">{invoiceCount(rows)}</p>
      <BillingTable title="Billing Overview invoices" rows={rows} empty={<EmptyInvoices hasRecords={invoices.length > 0} />} columns={[
        col('number','Invoice',row => <Link to={invoiceLink(row.id)}>{row.number}</Link>),
        col('account','Billing Account',row => <AccountLink data={data} row={row} />),
        moneyCol('amount','Amount'), statusCol(invoiceStatus), col('due','Due Date',row => <span className={invoiceStatus(row) === 'Overdue' ? 'billing-overdue-date' : undefined}>{billingDate(row.due)}</span>),
        viewCol(row => invoiceLink(row.id)),
      ]} />
    </section>
    <div className="billing-cross-links">
      <Link to={billingUrl('billing-plans')}>Plans & Subscriptions →</Link>
      <Link to={billingUrl('billing-usage')}>Usage & Invoices →</Link>
      <p className="tenant-muted">100-free rule: {freeRule}</p>
    </div>
  </>
}

export function BillingDirectory({ kind, data, entities, params, setParams, open, editable }) {
  const { get, change, clear } = queryControls(params, setParams, kind)
  const q = get('q').trim().toLowerCase()
  const status = get('status')
  const plan = get('plan')
  const tenant = get('tenant')
  const sub = get('subscription')
  const period = get('period', 'current')
  const sort = get('sort', 'popular')
  const filters = { query: get('q'), change, clear }

  if (kind === 'plans') {
    const order = sort === 'low' ? (a,b) => a.price - b.price : sort === 'high' ? (a,b) => b.price - a.price : sort === 'newest' ? newest('createdAt')
      : (a,b) => Number(b.code === 'START') - Number(a.code === 'START')
    const rows = data.plans.filter(row => (!status || row.status === status) && searchMatch(q, row.name, row.code)).sort(order)
    const columns = [
      col('name','Plan name',row => <div className="billing-plan-title"><Link to={planLink(row.id)}>{row.name}</Link>{row.code === 'START' && <span className="billing-popular">Most popular</span>}</div>),
      col('code','Code'), moneyCol('price','Price',row => <span className="billing-plan-price">{row.currency ?? 'AED'} {count(row.price)}{cycleUnit(row.cycle)}</span>),
      col('cycle','Billing cycle'), col('users','Max users',row => count(row.users)), col('entities','Max legal entities',row => count(row.entities)),
      col('invoices','Invoice volume',row => count(row.invoices) + '/month'), col('api','API quota',row => count(row.api) + '/month'),
      col('storage','Storage',row => count(row.storage) + ' GB'), col('support','Support'), col('subscriptions','Subscriptions',row =>
        <Link to={billingUrl('billing-subscriptions', undefined, { plan:row.id })}>{data.subscriptions.filter(sub => sub.planId === row.id).length}</Link>),
      viewCol(row => planLink(row.id), row => row.name),
    ]
    return <>
      <section className="panel tenant-list-panel">
        <Filters {...filters} placeholder="Search plan name or code">
          <Select label="Status" value={status} options={choicePairs(planStatuses)} change={value => change('status',value)} blank="All" />
          <Select label="Sort" value={sort} options={sorts} change={value => change('sort',value)} />
        </Filters>
        <BillingTable title="Plans" rows={rows} columns={columns} />
      </section>
      <BillingCard title="Plan Entitlements"><PlanEntitlements plans={data.plans} /></BillingCard>
    </>
  }
  if (kind === 'subscriptions') {
    const rows = data.subscriptions.filter(row => (!status || row.status === status) && (!plan || row.planId === plan) &&
      searchMatch(q, row.id, record(data.accounts,row.accountId)?.name)).sort(newest('start'))
    return <section className="panel tenant-list-panel">
      <Filters {...filters} placeholder="Search subscription or billing account">
        <Select label="Status" value={status} options={choicePairs(subscriptionStatuses)} change={value => change('status',value)} blank="All" />
        <Select label="Plan" value={plan} options={data.plans.map(row => [row.id,row.name])} change={value => change('plan',value)} blank="All" />
      </Filters>
      <BillingTable title="Subscriptions" rows={rows} columns={[
        col('id','Subscription',row => <Link to={subscriptionLink(row.id)}>{row.id}</Link>),
        col('account','Billing account',row => <AccountLink data={data} row={row} />),
        col('plan','Plan',row => record(data.plans,row.planId)?.name ?? '—'), statusCol(), dateCol('start','Started'), dateCol('renewal','Next billing date'),
        moneyCol('amount','Amount',row => amount(row.rate) + cycleUnit(row.cycle)),
        col('actions','Actions',row => <div className="tenant-actions billing-actions">
          <View to={subscriptionLink(row.id)} name={row.id} />
          {editable && subscriptionTargets(row.status).length > 0 && <select className="billing-status-select" aria-label={'Change status for ' + row.id} value="" onChange={event => open('Update subscription',row,event.target.value)}>
            <option value="" disabled>Change status</option>{subscriptionTargets(row.status).map(next => <option key={next}>{next}</option>)}
          </select>}
        </div>,'billing-actions-cell'),
      ]} />
    </section>
  }

  if (kind === 'usage') {
    const rows = usageHistory(data,entities).filter(row => (!tenant || row.entityId === tenant) && (!sub || row.subscription?.id === sub) &&
      periodMatches(row.month,period) && searchMatch(q,row.tenant,row.subscription?.id))
    const dateOptions = periodChoices.some(([key]) => key === period) ? periodChoices : [...periodChoices,[period,monthDate(period)]]
    return <section className="panel tenant-list-panel">
      <Filters {...filters} placeholder="Search tenant or subscription">
        <Select label="Tenant" value={tenant} options={entities.map(row => [row.id,row.legalName ?? row.name])} change={value => change('tenant',value)} blank="All tenants" />
        <Select label="Subscription" value={sub} options={data.subscriptions.map(row => [row.id,row.id])} change={value => change('subscription',value)} blank="All" />
        <Select label="Period" value={period} options={dateOptions} change={value => change('period',value)} />
      </Filters>
      <p className="tenant-muted billing-rule">{freeRule} Free usage does not count toward plan quota.</p>
      <BillingTable title="Usage" rows={rows} empty="No usage recorded yet." columns={[
        col('tenant','Tenant',row => <div className="billing-cell-stack"><Link to={tenantLink(row.entityId)}>{row.tenant}</Link><small>{tenantDisplayId(record(entities,row.entityId) ?? {id:row.entityId})}</small></div>),
        col('subscription','Subscription',row => row.subscription ? <Link to={subscriptionLink(row.subscription.id)}>{row.subscription.id}</Link> : '—'),
        col('plan','Plan'), col('month','Period',row => monthDate(row.month)), col('invoices','Invoices',row => count(row.totals.invoices)),
        col('volume','Invoice volume',row => count(row.totals.invoices) + ' / ' + count(row.caps.invoices)),
        col('api','API calls',row => count(row.totals.api)), col('apiQuota','API quota',row => count(row.caps.api)),
        col('users','Users',row => count(row.totals.users)), col('storage','Storage',row => count(row.totals.storage) + ' GB'),
        col('storageQuota','Storage quota',row => count(row.caps.storage) + ' GB'),
        moneyCol('cost','Cost',row => amount(usageCost(data,row))), viewCol(monthUsageUrl,row => row.tenant + ' usage'),
      ]} />
      <footer className="tenant-pagination"><strong>Total: {count(rows.reduce((total,row) => total + row.totals.invoices,0))} invoices</strong></footer>
    </section>
  }
  if (kind === 'invoices') return <section className="panel tenant-list-panel">
    <BillingTable title="ASP Invoices" rows={data.invoices.filter(row => !status || invoiceStatus(row) === status).sort(newest('issued'))} columns={invoiceColumns(data, true)} empty="No ASP invoices yet." />
  </section>
  return <section className="panel tenant-list-panel">
    <BillingTable title="Payments" rows={[...data.payments].sort(newest('paidAt'))} columns={paymentColumns(data, 'directory')} empty="No payments yet." />
  </section>
}

export function usageCost(data, row) {
  if (!row.subscription || record(data.accounts,row.accountId)?.tenantId !== row.entityId) return null
  const invoice = data.invoices.find(item => item.subscriptionId === row.subscription.id && (item.period ?? item.issued)?.startsWith(row.month))
  return invoice?.amount ?? null
}

export function invoiceColumns(data, directory = false) {
  return [
    col('number','Invoice',row => <Link to={invoiceLink(row.id)}>{row.number}</Link>),
    ...(directory ? [col('account','Billing account',row => <AccountLink data={data} row={row} />),
      col('subscription','Subscription',row => row.subscriptionId ? <Link to={subscriptionLink(row.subscriptionId)}>{row.subscriptionId}</Link> : '—')] : []),
    col('period','Period',row => monthDate(row.period ?? row.issued)), moneyCol('amount','Amount'), statusCol(invoiceStatus),
    col('due','Due date',row => <span className={invoiceStatus(row) === 'Overdue' ? 'billing-overdue-date' : undefined}>{billingDate(row.due)}</span>),
    col('paid','Paid date',row => billingDate(paidDate(data,row))), viewCol(row => invoiceLink(row.id)),
  ]
}

export function paymentColumns(data, context) {
  const invoice = col('invoice','Invoice',row => <Link to={invoiceLink(row.invoiceId)}>{record(data.invoices,row.invoiceId)?.number ?? row.invoiceId}</Link>)
  const method = col('method','Method',paymentMethod)
  const date = dateCol('paidAt','Date')
  const view = viewCol(row => paymentLink(row.id))
  const price = moneyCol('amount','Amount')
  const status = statusCol(paymentStatus)
  if (context === 'directory') return [col('id','Payment',row => <Link to={paymentLink(row.id)}>{row.id}</Link>), invoice,
    col('account','Billing account',row => <AccountLink data={data} row={row} />), price, method, status, date, view]
  if (context === 'invoice') return [date, method, price, status, col('transaction','Reference'), view]
  return [date, invoice, method, price, status, view]
}

