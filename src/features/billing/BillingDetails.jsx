import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import TenantPill from '../tenants/TenantPill.jsx'
import { tenantDisplayId } from '../tenants/tenantInvitation.js'
import { tenantDisplayStatus } from '../tenants/tenantFlowData.js'
import { activeGroups, groupHref, usePreviewGroups } from '../tenants/groupMembership.js'
import { billingMonth } from './commercialFixtures.js'
import { billingUrl, label, record, subscriptionActions } from './commercialModel.js'
import { periodStart } from './CommercialDialog.jsx'
import { invoiceColumns, paymentColumns, usageCost } from './BillingDirectories.jsx'
import PlanEntitlements from './PlanEntitlements.jsx'
import { AccountLink, amount, balance, BillingCard, BillingFacts, BillingTable, billingDate, col, count, cycleUnit, dateCol, invoiceLink,
  invoiceStatus, moneyCol, monthDate, paymentMethod, paymentStatus, planLink, statusCol, subscriptionLink, tenantLink, UsageBar, usageHistory, viewCol } from './BillingPresentation.jsx'

export const summaryTabs = ['Overview','Subscription Details','Billing Account','Linked Tenants','Plan & Entitlements','Usage History','Billing Invoices','Payment History']
const dash = '—'
const toInvoices = billingUrl('billing-invoices')
const toSubscriptions = billingUrl('billing-subscriptions')
const usedAccounts = (data, row) => record(data.accounts,row.accountId)
const print = () => window.print()
const dubaiDay = new Intl.DateTimeFormat('en-CA',{ dateStyle:'short', timeZone:'Asia/Dubai' })
const moneyFor = row => amount(row.amount,row.currency)
const sum = (rows, field) => rows.reduce((total,row) => total + (Number.isFinite(row[field]) ? row[field] : 0),0)
const sumKnown = (rows, field) => rows.some(row => Number.isFinite(row[field])) ? sum(rows,field) : undefined

export function BillingTabs({ label, tabs, active, choose }) {
  return <nav className="panel tenant-detail-tabs super-tenant-tabs billing-tabs" aria-label={label}>
    {tabs.map(([key,name]) => <button key={key} type="button" aria-current={key === active ? 'page' : undefined} onClick={() => choose(key)}>{name}</button>)}
  </nav>
}

function DetailHeader({ title, status, back, backLabel, description, actions }) {
  return <>
    <Link className="tenant-back" to={back}><ArrowLeft size={15} aria-hidden="true" />{backLabel}</Link>
    <header className="billing-record-heading"><div><div className="billing-record-title"><h1>{title}</h1>{status && <TenantPill value={status} />}</div>{description}</div>
      {actions && <div className="tenant-actions">{actions}</div>}
    </header>
  </>
}

function OverdueBanner({ row, graceDays }) {
  if (!row?.due || invoiceStatus(row) !== 'Overdue') return null
  const due = Date.parse(row.due)
  const today = Date.parse(dubaiDay.format(Date.now()))
  if (!Number.isFinite(due)) return null
  const day = 86400000
  const days = Math.max(0,(today - due) / day)
  const graceEnd = new Date(due + graceDays * day).toISOString().slice(0,10)
  const stop = new Date(due + (graceDays + 1) * day).toISOString().slice(0,10)
  return <p className="billing-overdue-banner" role="status">Overdue by {days} {days === 1 ? 'day' : 'days'} — sending continues for {graceDays} days grace from the due date, then stops. Receiving never stops. Grace period {billingDate(row.due)} to {billingDate(graceEnd)}. Sending stops {billingDate(stop)}.</p>
}

function PaymentHistory({ data, row, context, editable, open, graceDays }) {
  const invoice = context === 'invoice'
  const invoices = data.invoices.filter(item => invoice ? item.id === row.id : item.subscriptionId === row.id)
  const payments = data.payments.filter(item => invoice ? item.invoiceId === row.id : item.subscriptionId === row.id)
    .sort((a,b) => String(b.paidAt).localeCompare(String(a.paidAt)))
  const canRecord = editable && invoices.some(item => balance(data,item) > 0)
  const action = canRecord && <button className="tenant-primary" type="button" onClick={() => open('Record Payment',row)}>Record Payment</button>
  return <BillingCard title={invoice ? 'Payment Details' : 'Payment History'} action={payments.length > 0 && action}>
    {invoice && <OverdueBanner row={row} graceDays={graceDays} />}
    <BillingTable title={invoice ? 'Invoice payments' : 'Payment History'} rows={payments} columns={paymentColumns(data,context)}
      empty={<div className="billing-empty"><strong>No payments recorded yet.</strong>{action}</div>} />
  </BillingCard>
}

function UsageLimits({ rows, plan }) {
  const totals = rows.map(row => row.totals)
  return <>
    <UsageBar label="Invoice volume" used={sumKnown(totals,'invoices')} limit={plan?.invoices} />
    <UsageBar label="API calls" used={sumKnown(totals,'api')} limit={plan?.api} />
    <UsageBar label="Users" used={sumKnown(totals,'users')} limit={plan?.users} />
    <UsageBar label="Storage (GB)" used={sumKnown(totals,'storage')} limit={plan?.storage} />
  </>
}

export default function BillingDetails({ kind, row, data, entities, params, setParams, open, editable, planAdmin, graceDays }) {
  const groups = usePreviewGroups()
  const account = usedAccounts(data,row)
  const subscription = kind === 'subscriptions' ? row : record(data.subscriptions,row.subscriptionId ?? row.subscription?.id)
  const plan = kind === 'plans' ? row : record(data.plans,subscription?.planId)
  const tabs = kind === 'subscriptions' ? summaryTabs : kind === 'plans' ? ['Overview','Features & limits','Audit Timeline']
    : kind === 'invoices' ? ['Billing Invoice','Payment Details'] : kind === 'payments' ? ['Payment Details','Receipt'] : ['Usage History','Plan & Entitlements']
  const requested = params.get('tab') === 'Audit Timeline' && kind === 'subscriptions' ? 'Subscription Details' : params.get('tab')
  const tab = tabs.includes(requested) ? requested : tabs[0]
  const choose = value => { const next = new URLSearchParams(params); next.set('tab',value); setParams(next) }
  const group = activeGroups(groups).find(item => item.billingAccountId === account?.id)
  const usage = usageHistory(data,entities).filter(item => kind === 'usage' ? item.entityId === row.entityId : item.accountId === account?.id)
  const current = usage.filter(item => item.month === billingMonth)
  const accountOwner = record(entities,account?.tenantId)
  const accountFacts = [
    ['Billing account ID',account?.id], ['Account type',account?.model === 'Group Billing' ? 'Group' : account ? 'Individual' : null],
    ['Name',account?.name], ['Contact',account?.contact ?? accountOwner?.profile?.contactName],
    ['Email',account?.email], ['Phone',account?.phone], ['Address',account?.address], ['Payment method',paymentMethod(account ?? {})],
    ['VAT/Tax ID',account?.vatId ?? account?.taxId],
    ...(group ? [['Group',<Link to={groupHref(group.id)}>{group.name}</Link>]] : []),
  ]
  const subscriptionFacts = subscription ? [
    ['Subscription ID',subscription.id], ['Billing account',<AccountLink data={data} row={subscription} />],
    ['Plan',plan ? <Link to={planLink(plan.id)}>{plan.name}</Link> : <Link to={billingUrl('billing-plans')}>Not available — check subscription</Link>],
    ['Status',<TenantPill value={subscription.status} />], ['Start date',billingDate(subscription.start)],
    ['Current period',subscription.renewal ? billingDate(periodStart(subscription)) + ' – ' + billingDate(subscription.renewal) : null],
    ['Next billing date',billingDate(subscription.renewal)], ['Billing cycle',subscription.cycle],
    ['Price',amount(subscription.rate,plan?.currency) + cycleUnit(subscription.cycle)], ['Currency',plan?.currency ?? 'AED'],
    ['Auto-renew',subscription.autoRenew == null ? null : subscription.autoRenew ? 'Yes' : 'No'], ['Payment method',paymentMethod(subscription.method ? subscription : account ?? {})],
    ...(subscription.pendingPlan ? [['Scheduled plan',record(data.plans,subscription.pendingPlan.id)?.name],['Effective date',billingDate(subscription.pendingPlan.effective)]] : []),
  ] : []
  const headerActions = kind === 'subscriptions' && editable && subscriptionActions(row).map(action =>
    <button key={action} type="button" className="tenant-secondary" onClick={() => open(action,row)}>{action}</button>)
  const subscriptionInvoices = kind === 'subscriptions' ? data.invoices.filter(item => item.subscriptionId === row.id) : []
  const overdueInvoice = [...subscriptionInvoices].filter(item => invoiceStatus(item) === 'Overdue').sort((a,b) => a.due.localeCompare(b.due))[0]
  const planFacts = plan && [['Plan',plan.name],['Price',amount(plan.price,plan.currency) + cycleUnit(plan.cycle)],['Billing cycle',plan.cycle],
    ['Overage rate',plan.overageRate == null ? 'No overage rate configured' : amount(plan.overageRate,plan.currency) + ' per document']]
  const planSummary = planFacts && <BillingFacts values={planFacts} />
  const planLimits = plan && [[ 'Max users',count(plan.users)],['Max legal entities',count(plan.entities)],['Invoices per month',count(plan.invoices)],
    ['API calls per month',count(plan.api)],['Storage',count(plan.storage) + ' GB'],['Support tier',plan.support]]

  function content() {
    if (kind === 'subscriptions') {
      if (tab === 'Overview') return <div className="billing-pair">
        <BillingCard title="Subscription"><BillingFacts values={subscriptionFacts} />
          {plan && <Link to={planLink(plan.id)}>View plan</Link>}</BillingCard>
        <BillingCard title="Billing account"><BillingFacts values={accountFacts.slice(0,6)} /><Link to={subscriptionLink(row.id,'Billing Account')}>View billing account</Link>
          <h3>Usage limits · {monthDate(billingMonth)}</h3><UsageLimits rows={current} plan={plan} /></BillingCard>
      </div>
      if (tab === 'Subscription Details') return <BillingCard title={tab}><BillingFacts values={subscriptionFacts} />
        {data.audit.some(item => item.recordId === row.id) && <><h3>Audit Timeline</h3><AuditTable rows={data.audit.filter(item => item.recordId === row.id)} /></>}
      </BillingCard>
      if (tab === 'Billing Account') return <BillingCard title={tab}><BillingFacts values={accountFacts} /><h3>Linked subscriptions</h3>
        <BillingTable title="Linked subscriptions" rows={data.subscriptions.filter(item => item.accountId === account?.id)} columns={[
          col('id','Subscription',item => <Link to={subscriptionLink(item.id)}>{item.id}</Link>),
          col('plan','Plan',item => record(data.plans,item.planId)?.name ?? dash), statusCol(), dateCol('start','Started'), dateCol('renewal','Next billing date'),
        ]} /></BillingCard>
      if (tab === 'Linked Tenants') return <BillingCard title={tab}><BillingTable title={tab} rows={(account?.entityIds ?? []).map(id => record(entities,id)).filter(Boolean)} columns={[
        col('name','Tenant',item => <Link to={tenantLink(item.id)}>{label(item)}</Link>), col('tenantId','Tenant ID',tenantDisplayId),
        col('type','Type',item => item.id === group?.parentId ? 'Parent' : group?.memberIds.includes(item.id) ? 'Member' : 'Standalone'),
        statusCol(tenantDisplayStatus), col('joined','Joined',item => billingDate(item.joinedAt ?? item.joined)), viewCol(item => tenantLink(item.id),label),
      ]} /></BillingCard>
      if (tab === 'Billing Invoices') return <BillingCard title={tab}><BillingTable title={tab} rows={subscriptionInvoices.sort((a,b) => b.issued.localeCompare(a.issued))} columns={invoiceColumns(data)} empty="No ASP invoices yet." /></BillingCard>
      if (tab === 'Payment History') return <PaymentHistory {...{data,row,editable,open,graceDays}} context="subscription" />
    }
    if (tab === 'Plan & Entitlements' || tab === 'Features & limits') return <div className="billing-pair">
      <BillingCard title="Plan & Entitlements">{plan ? <>{planSummary}<PlanEntitlements plans={[plan]} /></>
        : <p className="billing-empty"><Link to={toSubscriptions}>Not available — check subscription</Link></p>}</BillingCard>
      <BillingCard title="Usage limits">{kind === 'plans' ? <BillingFacts values={planLimits} /> : <UsageLimits rows={kind === 'usage' ? [row] : current} plan={plan} />}</BillingCard>
    </div>
    if (tab === 'Usage History') {
      const months = [...new Set(usage.map(item => item.month))]
      const history = months.map(month => {
        const records = usage.filter(item => item.month === month)
        const values = records.map(item => item.totals)
        return { id:month, month, invoices:sumKnown(values,'invoices'), api:sumKnown(values,'api'), users:sumKnown(values,'users'),
          storage:sumKnown(values,'storage'), cost:sumKnown(records.map(item => ({ cost:usageCost(data,item) })),'cost') }
      })
      return <BillingCard title={tab}><BillingTable title={tab} rows={history} empty="No usage recorded yet." columns={[
        col('month','Month',item => <Link to={billingUrl('billing-usage',undefined,{ period:item.month, ...(kind === 'subscriptions' ? {subscription:row.id} : {tenant:row.entityId}) })}>{monthDate(item.month)}</Link>),
        col('invoices','Invoices',item => count(item.invoices)), col('api','API calls',item => count(item.api)),
        col('users','Users',item => count(item.users)), col('storage','Storage',item => item.storage == null ? dash : count(item.storage) + ' GB'), moneyCol('cost','Cost'),
      ]} /></BillingCard>
    }
    if (kind === 'plans') return <BillingCard title={tab}>{tab === 'Audit Timeline' ? <AuditTable rows={data.audit.filter(item => item.recordId === row.id)} /> : <>
      {planSummary}<BillingFacts values={planLimits} />
      <Link to={billingUrl('billing-subscriptions',undefined,{plan:row.id})}>View subscriptions</Link>
    </>}</BillingCard>
    if (kind === 'invoices') return tab === 'Billing Invoice' ? <InvoiceDocument {...{row,data,account}} />
      : <><PaymentHistory {...{data,row,editable,open,graceDays}} context="invoice" /><div className="billing-only-print"><InvoiceDocument {...{row,data,account}} /></div></>
    return <PaymentDocument {...{tab,row,data,account}} />
  }

  return <>
    <DetailHeader title={kind === 'plans' ? row.name : kind === 'invoices' ? row.number : kind === 'usage' ? row.tenant : row.id}
      status={kind === 'invoices' ? invoiceStatus(row) : kind === 'payments' ? paymentStatus(row) : kind !== 'usage' ? row.status : undefined}
      back={kind === 'subscriptions' ? toSubscriptions : kind === 'invoices' ? toInvoices : kind === 'payments' ? billingUrl('billing-payments') : billingUrl(kind === 'plans' ? 'billing-plans' : 'billing-usage')}
      backLabel={kind === 'subscriptions' ? 'Back to subscriptions' : kind === 'plans' ? 'Back to plans' : 'Back to Usage & Invoices'}
      description={account && <div className="billing-header-links"><AccountLink data={data} row={row} />{kind === 'invoices' && row.subscriptionId && <Link to={subscriptionLink(row.subscriptionId)}>{row.subscriptionId}</Link>}</div>}
      actions={kind === 'subscriptions' ? headerActions : kind === 'invoices' ? <button className="tenant-secondary" type="button" onClick={print}>Print / Save as PDF</button>
        : kind === 'plans' && planAdmin ? <button type="button" className="tenant-secondary" onClick={() => open(row.status === 'Active' ? 'Deactivate plan' : 'Activate plan',row)}>{row.status === 'Active' ? 'Set inactive' : 'Activate plan'}</button> : null} />
    {kind === 'subscriptions' && tab === 'Overview' && invoiceStatus(overdueInvoice ?? {}) === 'Overdue' && <OverdueBanner row={overdueInvoice} graceDays={graceDays} />}
    <BillingTabs label="Billing details sections" tabs={tabs.map(name => [name,name])} active={tab} choose={choose} />
    {content()}
  </>
}

function InvoiceDocument({ row, data, account }) {
  const charged = [
    ...(row.planCharge != null ? [{ id:'base', description:'Base plan', quantity:1, unit:row.planCharge, amount:row.planCharge }] : []),
    ...(row.overageDocuments > 0 ? [{ id:'overage', description:'Overage', quantity:row.overageDocuments, unit:row.overageRate, amount:row.overUsageCharge }] : []),
    ...(row.adjustments ?? []).map((item,index) => ({ ...item, id:item.id ?? 'adjustment-' + index })),
  ]
  const knownCharges = charged.length > 0 && charged.every(item => Number.isFinite(item.amount))
  const subtotal = row.subtotal ?? (knownCharges ? sum(charged,'amount') : null)
  return <div className="billing-print">
    <BillingCard title="Billing Invoice"><p className="tenant-muted">Test billing document</p><BillingFacts values={[
      ['Invoice number',row.number], ['Issue date',billingDate(row.issued)], ['Due date',billingDate(row.due)], ['Issuer',row.issuer],
      ['Bill to',row.payerName ?? account?.payerName], ['Subscription',row.subscriptionId ? <Link to={subscriptionLink(row.subscriptionId)}>{row.subscriptionId}</Link> : null],
    ]} />
      <h3>Itemised charges</h3>
      <BillingTable title="Itemised charges" rows={charged} columns={[
        col('description','Description'), col('quantity','Quantity',item => count(item.quantity),'billing-quantity'),
        moneyCol('unit','Unit price',item => amount(item.unit,row.currency)), moneyCol('amount','Amount',item => amount(item.amount,row.currency)),
      ]} empty="No itemised charges recorded." />
      <BillingFacts values={[
        ['Subtotal',amount(subtotal,row.currency)], ['VAT (5%)',amount(row.vatAmount,row.currency)], ['Total',moneyFor(row)],
        ['Payment status',<TenantPill value={invoiceStatus(row)} />], ['Notes',row.notes],
      ]} />
    </BillingCard>
  </div>
}

function PaymentDocument({ tab, row, data, account }) {
  const invoice = record(data.invoices,row.invoiceId)
  const receipt = row.receipt
  const status = paymentStatus(row)
  const reference = row.transaction ?? row.reference
  const refund = row.refund ?? data.payments.find(item => item.refundsPaymentId === row.id)
  const related = [
    ['Invoice',invoice && <Link to={invoiceLink(invoice.id)}>{invoice.number}</Link>],
    ['Billing account',<AccountLink data={data} row={row} />],
    ['Subscription',row.subscriptionId ? <Link to={subscriptionLink(row.subscriptionId)}>{row.subscriptionId}</Link> : null],
  ]
  return tab === 'Receipt' ? <div className="billing-print"><BillingCard title={'Receipt for ' + row.id} action={receipt && <button className="tenant-secondary billing-print-button" type="button" onClick={print}>Print / Save as PDF</button>}>
    {receipt ? <>
      <p className="tenant-muted">Test payment receipt</p>
      <BillingFacts values={[[ 'Receipt number',receipt],['Receipt date',billingDate(row.paidAt)],['Billed to',invoice?.payerName ?? account?.payerName]]} />
      <BillingTable title="Receipt items" rows={[{id:row.id,description:invoice?.number ?? 'Invoice payment',amount:row.amount,currency:row.currency}]}
        columns={[col('description','Description'),moneyCol('amount','Amount')]} />
      <BillingFacts values={[[ 'Total paid',moneyFor(row)],['Payment method',paymentMethod(row)],['Transaction reference',reference]]} />
    </> : <p className="billing-empty">No receipt is available for this payment.</p>}
  </BillingCard></div> : <BillingCard title="Payment Details">
    <BillingFacts values={[[ 'Payment ID',row.id],...related,['Amount',moneyFor(row)],['Method',paymentMethod(row)],['Status',<TenantPill value={status} />],
      ['Date',billingDate(row.paidAt)],['Reference',reference],['Notes',row.notes ?? row.reason]]} />
    <div className="billing-cross-links"><strong>Related records</strong>{related.map(([label,link]) => link && <span key={label}>{link}</span>)}</div>
    {status === 'Refunded' && <><h3>Refund record</h3>{refund ? <BillingFacts values={[
      ['Refund ID',refund.id],['Date',billingDate(refund.date ?? refund.paidAt)],['Amount',moneyFor(refund)],['Reason',refund.reason],
    ]} /> : <p className="billing-empty">No linked refund record is available.</p>}</>}
  </BillingCard>
}

function AuditTable({ rows }) {
  return <BillingTable title="Billing audit timeline" rows={rows} columns={[
    dateCol('at','Date'),col('actor','Actor'),col('action','Action'),col('reason','Reason'),
  ]} empty="No audit events yet." />
}

