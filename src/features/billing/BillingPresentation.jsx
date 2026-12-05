import { Eye } from 'lucide-react'
import { Link } from 'react-router-dom'
import DataTable from '../../components/DataTable.jsx'
import { DetailCard, DetailFacts, UsageBar } from '../tenants/TenantDetailCards.jsx'
import TenantPill from '../tenants/TenantPill.jsx'
import { formatTenantDate } from '../tenants/model.js'
import { billingUrl, record, usageRows } from './commercialModel.js'
import { billingMonth } from './commercialFixtures.js'

export { DetailCard as BillingCard, DetailFacts as BillingFacts, UsageBar }

export const freeRule = '100 free services per year per TIN (sent + received), reset on the agreement-signature anniversary.'
export const count = (number) => number == null || !Number.isFinite(Number(number)) ? '—' : Number(number).toLocaleString('en-AE')
const decimal = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const amount = (value, currency = 'AED') => value != null && Number.isFinite(Number(value)) ? currency + ' ' + decimal.format(value) : '—'
export const billingDate = value => Number.isFinite(Date.parse(value)) ? formatTenantDate(value) : '—'
export const monthDate = value => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value)) : '—'
export const cycleUnit = value => value === 'Yearly' ? '/year' : value === 'Monthly' ? '/month' : ''
export const tenantLink = id => '/super-admin/tenants/' + encodeURIComponent(id)
export const subscriptionLink = (id, tab) => billingUrl('billing-subscriptions', id, tab ? { tab } : undefined)
export const invoiceLink = id => billingUrl('billing-invoices', id)
export const paymentLink = id => billingUrl('billing-payments', id)
export const planLink = id => billingUrl('billing-plans', id, { section: 'plans' })
export const invoiceStatus = row => ['Paid','Overdue'].includes(row.status) ? row.status : 'Pending'
export const paymentStatus = row => row.status === 'Paid' ? 'Completed' : row.status

export const periodChoices = [['all', 'All periods'], ['current', 'Current month'], ['last', 'Last month'], ['quarter', 'Last quarter']]
export const offsetMonth = offset => {
  const [year, month] = billingMonth.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7)
}
export function periodMatches(date, period) {
  const month = String(date ?? '').slice(0, 7)
  if (period === 'current') return month === billingMonth
  if (period === 'last') return month === offsetMonth(-1)
  if (period === 'quarter') {
    const monthNumber = Number(billingMonth.slice(5, 7))
    const quarterStart = -((monthNumber - 1) % 3)
    return month >= offsetMonth(quarterStart - 3) && month < offsetMonth(quarterStart)
  }
  return !period || period === 'all' || month === period
}

export const col = (id, label, render, className) => ({ id, label, render: render ?? (row => row[id] ?? '—'), className })
export const moneyCol = (id, label, render) => col(id, label, render ?? (row => amount(row[id], row.currency)), 'billing-number')
export const dateCol = (id, label) => col(id, label, row => billingDate(row[id]))
export const statusCol = (resolve = row => row.status) => col('status', 'Status', row => <TenantPill value={resolve(row)} />)
export function View({ to, name }) {
  return <Link className="tenant-row-action" to={to} aria-label={'View ' + name} title={'View ' + name}><Eye size={15} aria-hidden="true" /></Link>
}
export const viewCol = (to, name = row => row.number ?? row.id) => col('actions', 'Actions', row => <View to={to(row)} name={name(row)} />, 'billing-actions-cell')
export function BillingTable({ title, rows, columns, empty = 'No records yet' }) {
  return <DataTable className="tenant-table billing-table" label={title} rows={rows} columns={columns} emptyMessage={typeof empty === 'string' ? <div className="billing-empty">{empty}</div> : empty} />
}

export function AccountLink({ data, row, text }) {
  const account = record(data.accounts, row.accountId)
  const subscription = row.subscriptionId ?? (data.subscriptions.some(item => item.id === row.id) ? row.id : data.subscriptions.find(item => item.accountId === row.accountId && item.status !== 'Cancelled')?.id)
  const name = text ?? account?.name ?? row.accountId ?? '—'
  return subscription ? <Link to={subscriptionLink(subscription, 'Billing Account')}>{name}</Link> : name
}

export function paymentMethod(row) {
  const method = String(row.method ?? '')
  if (/card/i.test(method)) {
    const digits = String(row.last4 ?? row.cardLast4 ?? method.match(/[•*x]{2,}\s*(\d{4})$/i)?.[1] ?? '').replace(/\D/g, '').slice(-4)
    return digits.length === 4 ? 'Card •••• ' + digits : 'Card'
  }
  if (/bank transfer/i.test(method)) return 'Bank transfer'
  return /^cash$/i.test(method) ? 'Cash' : '—'
}

export function completedPayments(data, invoice) {
  return data.payments.filter(row => row.invoiceId === invoice.id && paymentStatus(row) === 'Completed')
}
export function balance(data, invoice) {
  if (invoice.status === 'Paid') return 0
  return Math.max(0, (Math.round(invoice.amount * 100) - completedPayments(data, invoice).reduce((sum, row) => sum + Math.round(row.amount * 100), 0)) / 100)
}
export function paidDate(data, invoice) {
  return invoice.status === 'Paid' ? invoice.paidAt ?? completedPayments(data, invoice).map(row => row.paidAt).sort().at(-1) : undefined
}

export function usageHistory(data, entities) {
  return [...new Set(data.usage.map(row => row.month))].sort().reverse().flatMap(month => usageRows(data, entities, month, false).map(row => ({
    ...row, id: row.entityId + ':' + month, subscription: data.subscriptions.find(item => item.accountId === row.accountId && item.status !== 'Cancelled'),
  })))
}

