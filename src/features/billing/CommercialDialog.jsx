import { useState } from 'react'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { amount, billingDate } from './BillingPresentation.jsx'
import { cycles, entitlements, record, subscriptionTargets } from './commercialModel.js'
import { productDecision } from './PlanEntitlements.jsx'

const numberFields = [['users','Max users'], ['entities','Max legal entities'], ['invoices','Monthly invoice volume'], ['api','API quota'], ['storage','Storage GB']]
const nextAction = { Active: 'Reactivate subscription', Suspended: 'Suspend subscription', Cancelled: 'Cancel subscription' }

export function periodStart(row) {
  if (row.periodStart) return row.periodStart
  const ends = new Date(row.renewal + 'T00:00:00Z')
  if (!Number.isFinite(+ends)) return row.start
  const day = ends.getUTCDate()
  ends.setUTCDate(1)
  ends.setUTCMonth(ends.getUTCMonth() - (row.cycle === 'Yearly' ? 12 : 1))
  ends.setUTCDate(Math.min(day, new Date(Date.UTC(ends.getUTCFullYear(), ends.getUTCMonth() + 1, 0)).getUTCDate()))
  return [row.start, ends.toISOString().slice(0, 10)].sort().at(-1)
}

export default function CommercialDialog({ action, row, initialStatus, data, close, save }) {
  const [error, setError] = useState('')
  const [planId, setPlanId] = useState('')
  const [effective, setEffective] = useState('now')
  const [status, setStatus] = useState(initialStatus ?? '')
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState([])
  const create = action === 'Create plan'
  const change = action === 'Change plan'
  const update = action === 'Update subscription'
  const current = record(data.plans, row?.planId)
  const plan = record(data.plans, planId)
  const choices = data.plans.filter(item => item.id !== current?.id && item.status === 'Active' && ['START', 'GROUP'].includes(item.code))
  const today = new Date().toISOString().slice(0, 10)
  const ends = Date.parse(row?.renewal)
  const starts = row?.renewal ? Date.parse(periodStart(row)) : NaN
  const credit = Number.isFinite(starts) && ends > starts ? (row.rate ?? current?.price ?? 0) * Math.max(0, Math.min(1, (ends - Date.parse(today)) / (ends - starts))) : 0
  const charge = plan ? Math.max(0, Math.round((plan.price - credit) * 100) / 100) : null
  const submitDisabled = update ? !status || !reason.trim() : change ? !plan : !create && !reason.trim()

  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    try {
      save(action, row?.id, {
        ...values, features: checked,
        reason: create ? 'Plan created' : change ? (effective === 'next' ? 'Plan change scheduled for next billing cycle' : 'Immediate plan change') : reason.trim(),
        planId, effective, updateAction: nextAction[status], confirm: 'yes',
      })
    } catch (failure) { setError(failure.message) }
  }
  const input = (key, label, options = {}) => <label key={key}>{label}<input name={key} required {...options} /></label>
  const select = (key, label, options) => <label>{label}<select name={key} required><option value="">Select</option>{options.map(value => <option key={value}>{value}</option>)}</select></label>

  return <UserDialog title={update ? 'Update subscription' : change ? 'Change plan' : action} showClose className={create ? 'billing-dialog billing-plan-dialog' : 'billing-dialog'}
    close={close} error={error} submit={submit} submitDisabled={submitDisabled}
    label={create ? 'Create plan' : change ? 'Change plan' : 'Confirm'}>
    {create ? <>
      <div className="billing-form-grid billing-plan-grid">
        {input('name', 'Name', { maxLength: 120 })}{input('code', 'Code', { maxLength: 30, placeholder: 'e.g. STARTER', className: 'billing-plan-code' })}
        {select('cycle', 'Billing cycle', cycles)}{input('price','Price AED', { type:'number', min:0, step:'.01' })}
        {numberFields.map(([key, label]) => input(key, label, { type:'number', min:0, step:key === 'storage' ? '.01' : '1' }))}
        {select('support', 'Support tier', ['Standard','Priority','Dedicated'])}
      </div>
      <fieldset className="billing-checks billing-plan-features"><legend>Entitlements</legend>{entitlements.map(feature =>
        <label key={feature} className="billing-check"><input type="checkbox" checked={checked.includes(feature)} onChange={event =>
          setChecked(list => event.target.checked ? [...list, feature] : list.filter(item => item !== feature))} />{feature}</label>)}</fieldset>
      <p className="tenant-muted">{productDecision}</p>
      {checked.some(feature => ['Webhooks', 'ERP & SFTP'].includes(feature)) && <p className="status-warning">These selections apply only to the Group tier. You can still create the plan.</p>}
    </> : change ? <>
      <div className="billing-form-grid billing-plan-grid">
        <label>Current plan<input readOnly value={current?.name ?? '—'} /></label>
        <label>New plan<select required value={planId} onChange={event => setPlanId(event.target.value)}><option value="">Select the other plan</option>
          {choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      </div>
      <fieldset className="billing-checks"><legend>Effective date</legend>
        <label className="billing-check"><input type="radio" name="effective" value="now" checked={effective === 'now'} onChange={() => setEffective('now')} /> Immediately</label>
        <label className="billing-check"><input type="radio" name="effective" value="next" checked={effective === 'next'} disabled={!row.renewal || row.renewal <= today} onChange={() => setEffective('next')} /> Next billing cycle</label>
      </fieldset>
      {plan && <p className="tenant-muted">{effective === 'next' ? 'No charge until next billing cycle on ' + billingDate(row.renewal) + '.' : 'Estimated prorated charge today: ' + amount(charge) + '. Test mode does not collect payment.'}</p>}
      {plan?.code === 'START' && <p className="status-warning">Downgrading to Starter closes Webhooks and ERP & SFTP when the change takes effect. Their data stays readable, and their actions stop.</p>}
    </> : <>
      {update ? <label>New status<select required value={status} onChange={event => setStatus(event.target.value)}><option value="">Select status</option>
        {subscriptionTargets(row.status).map(value => <option key={value}>{value}</option>)}</select></label> : <p>Confirm {action.toLowerCase()} for {row.name}.</p>}
      <label>Reason<textarea value={reason} onChange={event => setReason(event.target.value)} rows={3} maxLength={500} required /></label>
    </>}
  </UserDialog>
}
