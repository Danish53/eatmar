import { useEffect, useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { previewFixtures } from '../app/previewMode.js'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import BillingDetails, { BillingTabs } from '../features/billing/BillingDetails.jsx'
import { BillingDirectory, BillingOverview } from '../features/billing/BillingDirectories.jsx'
import { amount, balance, billingDate, usageHistory } from '../features/billing/BillingPresentation.jsx'
import CommercialDialog from '../features/billing/CommercialDialog.jsx'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { allowedBilling, billingModules, billingTabs, billingUrl, label, record, updateCommercial } from '../features/billing/commercialModel.js'
import { readCommercial, saveCommercial } from '../features/billing/commercialPreview.js'
import { useLocalTenants } from '../features/tenants/localTenantState.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { readManagedAccount } from '../features/users/api.js'
import { recordDemoChange } from '../features/users/demoAudit.js'
import { usePlatformPolicy } from '../features/users/platformPolicy.js'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import '../styles/tenants.css'
import '../styles/tenantDirectory.css'
import '../styles/billingCommercial.css'

const descriptions = {
  billing: 'Revenue, outstanding and subscriptions at a glance.',
  'billing-plans': 'Plans tenants can buy, and the subscriptions running on them.',
  'billing-usage': 'How much each tenant used, what they were billed, and what they paid.',
}
const methods = ['Card','Bank transfer','Cash']
const utcDay = new Intl.DateTimeFormat('en-CA',{ dateStyle:'short', timeZone:'Asia/Dubai' })
const today = () => utcDay.format(Date.now())

function RecordPayment({ data, row, close, save, enabled }) {
  const invoices = data.invoices.filter(item => (row.number ? item.id === row.id : item.subscriptionId === row.id) && balance(data,item) > 0)
  const [invoiceId,setInvoice] = useState(invoices.length === 1 ? invoices[0].id : '')
  const [confirmed,setConfirmed] = useState(false)
  const [error,setError] = useState('')
  const invoice = record(invoices,invoiceId)
  const outstanding = invoice ? balance(data,invoice) : undefined
  function submit(event) {
    event.preventDefault()
    if (!enabled || !confirmed || !invoice) return
    try { save(Object.fromEntries(new FormData(event.currentTarget))) }
    catch (failure) { setError(failure.message) }
  }
  return <UserDialog title="Record Payment" label="Record Payment" showClose className="billing-dialog" error={error} close={close} submit={submit} submitDisabled={!enabled || !confirmed || !invoice}>
    {enabled ? <p className="tenant-muted">Test mode records payments in this browser.</p> : <p className="tenant-muted">Recording payments requires a connected billing service.</p>}
    {invoices.length !== 1 ? <label>Invoice<select name="invoice" required value={invoiceId} onChange={event => { setInvoice(event.target.value); setConfirmed(false) }}>
      <option value="">Select unpaid invoice</option>{invoices.map(item => <option key={item.id} value={item.id}>{item.number}</option>)}
    </select></label> : <input type="hidden" name="invoice" value={invoiceId} />}
    {invoice && <p className="tenant-muted">{invoice.number} · Outstanding {amount(outstanding,invoice.currency)}</p>}
    <div className="billing-form-grid">
      <label>Amount AED<input name="amount" type="number" min="0.01" step="0.01" max={outstanding} required /></label>
      <label>Method<select name="method" required><option value="">Select method</option>{methods.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Date<input type="date" name="date" min={invoice?.issued} max={today()} required /></label>
      <label>Reference<input name="reference" maxLength={120} required /></label>
    </div>
    <label className="tenant-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm these payment details.</label>
  </UserDialog>
}

export default function BillingCommercialPage({ module }) {
  const local = useLocalTenants()
  const { recordId } = useParams()
  const [params,setParams] = useSearchParams()
  const [data,setData] = useState(readCommercial)
  const { billing: { graceDays } } = usePlatformPolicy()
  useEffect(() => { setData(readCommercial()) },[graceDays])
  const [dialog,setDialog] = useState(null)
  const [notice,setNotice] = useState('')
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const demo = preview && previewFixtures
  const can = permission => allowedBilling(account,preview,permission)
  const editable = demo && can('billing:update')
  const planAdmin = editable && (preview || account?.role === 'Super Admin')
  const tabs = billingTabs[module] ?? []
  const kind = tabs.find(([key]) => key === params.get('section'))?.[0] ?? tabs[0]?.[0]
  const title = billingModules.find(([key]) => key === module)?.[1]
  const entities = local.filter(row => row.legalEntityId)
  const selected = !recordId ? undefined : kind === 'usage'
    ? usageHistory(data,entities).find(item => item.entityId === recordId && item.month === (params.get('period') ?? billingMonth))
    : record(data[kind] ?? [],recordId)
  const open = (action,row,initialStatus) => setDialog({action,row,initialStatus})
  const close = () => setDialog(null)

  function save(action,id,input) {
    if (!editable || (['Create plan','Activate plan','Deactivate plan'].includes(action) && !planAdmin)) throw new Error('This action requires an authorized billing workspace.')
    const next = updateCommercial(readCommercial(),action,id,input,entities)
    saveCommercial(next)
    const entry = next.audit[0]
    if (entry) {
      const billingAccount = record(next.accounts,entry.accountId)
      const event = action === 'Create plan' ? { ...entry, action: 'Plan created', after: { name: record(next.plans,entry.recordId)?.name, status: 'Active' } } : entry
      recordDemoChange({...event,tenantId:billingAccount?.tenantId},'Subscription & Billing',billingAccount ? label(record(entities,billingAccount.tenantId)) : undefined)
    }
    setData(readCommercial())
    close()
    setNotice(action === 'Create plan' ? 'Plan created in Test.' : 'Billing change recorded in Test.')
  }

  function savePayment(fields) {
    if (!editable) throw new Error('Recording payments requires a connected billing service.')
    const current = readCommercial()
    const invoice = record(current.invoices,fields.invoice)
    const cents = Math.round(Number(fields.amount) * 100)
    if (!invoice || !methods.includes(fields.method) || typeof fields.reference !== 'string' || !fields.reference.trim()
      || !/^\d{4}-\d{2}-\d{2}$/.test(fields.date ?? '') || fields.date > today() || fields.date < invoice.issued
      || !Number.isFinite(cents) || cents <= 0 || cents > Math.round(balance(current,invoice) * 100)) {
      throw new Error('Enter a valid payment date, amount, method and reference within the outstanding balance.')
    }
    if ((dialog.row.number ? invoice.id !== dialog.row.id : invoice.subscriptionId !== dialog.row.id)
      || current.payments.some(item => item.invoiceId === invoice.id && item.transaction === fields.reference.trim())) throw new Error('Choose an unpaid invoice and enter a unique reference.')
    const payment = { id: 'DEMO-PAY-' + crypto.randomUUID().slice(0,8).toUpperCase(), invoiceId:invoice.id, subscriptionId:invoice.subscriptionId,
      accountId:invoice.accountId, paidAt:fields.date, amount:cents/100, currency:invoice.currency, method: fields.method,
      transaction:fields.reference.trim(), status:'Paid' }
    const priorBalance = balance(current,invoice)
    const paid = Math.round(priorBalance * 100) === cents
    const event = {id:crypto.randomUUID(),recordId:payment.id,accountId:invoice.accountId,action:'Payment recorded',actor:'Preview Super Admin',
      reason:payment.transaction,before:priorBalance,after:Math.max(0,(Math.round(priorBalance * 100) - cents)/100),at:new Date().toISOString()}
    saveCommercial({ ...current,payments:[...current.payments,payment], audit:[event,...current.audit],
      invoices:current.invoices.map(item => item.id === invoice.id && paid ? { ...item,status:'Paid',paidAt:payment.paidAt } : item) })
    const billingAccount = record(current.accounts,invoice.accountId)
    recordDemoChange({...event,tenantId:billingAccount?.tenantId,resourceId:invoice.id},'Subscription & Billing',label(record(entities,billingAccount?.tenantId)))
    setData(readCommercial())
    close()
    setNotice('Payment recorded in Test on ' + billingDate(payment.paidAt) + '.')
  }

  if (!can('billing:view')) return <PageState type="error" message="Your permissions do not include billing." />
  if (!demo) return <div className="tenants-view tenant-directory super-tenants billing-workspace"><PageHeader title={title} description={descriptions[module]} />
    <PageState message="Billing data connection unavailable." /></div>
  const legacyInvoice = kind === 'invoices' ? ({ 'DEMO-BI-01':'DEMO-BILL-001','DEMO-BI-02':'DEMO-BILL-002' })[recordId] : null
  if (legacyInvoice) return <Navigate to={billingUrl('billing-invoices',legacyInvoice,Object.fromEntries(params))} replace />
  if (recordId && !selected && kind === 'subscriptions') {
    const subscription = data.subscriptions.find(row => row.accountId === recordId)
    if (subscription) return <Navigate to={billingUrl('billing-subscriptions',subscription.id,{tab:'Billing Account'})} replace />
  }
  if (recordId && !selected) return <div className="tenants-view billing-workspace"><Link className="tenant-back" to={billingUrl(module)}>
    <ArrowLeft size={15} aria-hidden="true" />Back to {title}</Link><PageState type="error" message="Billing record unavailable for the selected period." /></div>
  const shared = { data, entities, params, setParams, open, editable, planAdmin, graceDays }
  return <div className="tenants-view tenant-directory super-tenants billing-workspace">
    {!selected && <PageHeader title={title} description={descriptions[module]} actions={module === 'billing-plans' && planAdmin &&
      <button type="button" className="tenant-primary" onClick={() => open('Create plan')}><Plus size={15} aria-hidden="true" />Create plan</button>} />}
    {!selected && tabs.length > 0 && <BillingTabs label={title} tabs={tabs} active={kind} choose={section => { setNotice(''); setParams({section}) }} />}
    {notice && <p role="status" className="company-success">{notice}</p>}
    {!kind ? <BillingOverview {...shared} /> : selected ? <BillingDetails {...shared} kind={kind} row={selected} /> : <BillingDirectory {...shared} kind={kind} />}
    {dialog?.action === 'Record Payment' ? <RecordPayment data={data} row={dialog.row} close={close} save={savePayment} enabled={editable} /> :
      dialog && <CommercialDialog key={dialog.action + dialog.row?.id} {...dialog} data={data} close={close} save={save} />}
  </div>
}
