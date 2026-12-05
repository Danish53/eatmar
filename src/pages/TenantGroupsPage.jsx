import { recordDemoChange } from '../features/users/demoAudit.js'
import { juniperGroupMemberAdded } from '../features/tenants/tenantPreviewData.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { billingUrl, money, monthlyRate, tenantCommercial } from '../features/billing/commercialModel.js'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { useState } from 'react'
import { ArrowLeft, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/FoundationUI.jsx'
import { AccessSearch } from '../features/users/AccessControls.jsx'
import { tenantDisplayId } from '../features/tenants/tenantInvitation.js'
import { auditTime, changedFields, auditValue } from '../features/users/auditModel.js'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { readManagedAccount, userRequest } from '../features/users/api.js'
import TenantInvoiceTable from '../features/invoices/TenantInvoiceTable.jsx'
import { changePreviewMembership, groupBilling, groupLimitMessage, groupStatus, previewGroupsSnapshot, savePreviewGroups, usePreviewGroups } from '../features/tenants/groupMembership.js'
import { formatTenantDate } from '../features/tenants/model.js'
import { tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { groupsApi, isTenantPreview, resourceRows, tenantDisplayStatus, tenantIdOf, tenantsApi, useTenantResource } from '../features/tenants/tenantFlowData.js'
import { TenantPill } from './TenantsPage.jsx'
import '../styles/groupManagement.css'

const tabs = [['members', 'Members'], ['billing', 'Billing'], ['invoices', 'Invoices'], ['audit', 'Audit Log']]
const keyRows = (rows) => rows.map((row, index) => ({ ...row, id: tenantIdOf(row) ?? index }))
const groupRoute = '/super-admin/groups'
const tenantLink = (row) => tenantBase + '/' + encodeURIComponent(tenantIdOf(row))
const countLabel = count => count + (count === 1 ? ' member' : ' members')
const deleteTip = 'This group has members. Remove them before deleting it.'

export default function TenantGroupsPage() {
  const [params, setParams] = useSearchParams()
  const groups = usePreviewGroups()
  const [revision, refresh] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [newMembers, setNewMembers] = useState([])
  const [checks, setChecks] = useState([])
  const [payer, setPayer] = useState('')
  const [name, setName] = useState('')
  const [reason, setReason] = useState('')
  const [billingType, setBillingType] = useState('parent')
  const [confirmed, setConfirmed] = useState(false)
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const mayManage = preview || account?.role === 'Super Admin'
  const id = params.get('group')
  const tab = tabs.find(([value]) => value === params.get('tab'))?.[0] ?? 'members'
  const memberFilter = params.get('member') ?? ''
  const localTenants = useLocalTenants()
  const retries = useReportingRetries()
  const commercial = readCommercial()
  const invoiceTotal = ids => commercial.usage.filter(row => row.month === billingMonth && ids.includes(row.entityId)).reduce((sum,row) => sum + row.ar + row.ap, 0)
  const endpoint = id ? groupsApi + '/' + encodeURIComponent(id) : groupsApi
  const remote = useTenantResource(preview ? null : endpoint, revision)
  const group = id ? preview ? groups.find((item) => item.id === id && !item.removed) : remote.data?.group ?? remote.data : null
  const localRows = groups.filter((item) => !item.removed).map((item) => {
    const members = item.memberIds.map((memberId) => localTenants.find((row) => row.id === memberId)).filter(Boolean)
      .map(row => ({...row, invoicesThisMonth:invoiceTotal([row.id]), quotaUsed:invoiceTotal([row.id])}))
    return { ...item, audit: item.id === 'DEMO-BA-01' && !item.audit?.some(event=>event.id===juniperGroupMemberAdded.id) ? [juniperGroupMemberAdded,...(item.audit ?? [])] : item.audit, parent: localTenants.find((row) => row.id === item.parentId), members,
      invoicesThisMonth: invoiceTotal([item.parentId, ...item.memberIds]) }
  })
  const detail = preview && group ? localRows.find((item) => item.id === group.id) : group
  const parent = detail?.parent ?? detail?.parentTenant
  const members = detail?.members ?? []
  const groupRows = [...(parent ? [{ ...parent, groupParent: true, invoicesThisMonth: preview ? invoiceTotal([tenantIdOf(parent)]) : parent.invoicesThisMonth }] : []), ...members]
  const billing = preview ? groupBilling(detail, commercial) : detail?.billing ?? {}
  const candidateParams = new URLSearchParams({ page: '1', limit: '50' })
  const candidatesResponse = useTenantResource(!preview && ['create', 'link'].includes(dialog?.type) ? tenantsApi + '?' + candidateParams : null, revision)
  const occupied = new Map(groups.filter(item => !item.removed && item.id !== id)
    .flatMap(item => [item.parentId, ...item.memberIds].map(tenantId => [tenantId, item.name])))
  const candidates = preview ? localTenants : resourceRows(candidatesResponse.data)
  const selected = candidates.find(row => tenantIdOf(row) === selectedId)
  const participant = row => row?.participantId ?? row?.participant
  const grant = row => (row?.grant?.status ?? row?.grantStatus) === 'Active'
  const memberIssue = (row, parentRow) => {
    const tenantId = tenantIdOf(row)
    if (tenantId === tenantIdOf(parentRow ?? {})) return 'Parent company'
    if (row.tin && (row.tin === parentRow?.tin || participant(row) && participant(row) === participant(parentRow))) return 'This is a branch of the parent tenant, not a separate member.'
    if (members.some(member => tenantIdOf(member) === tenantId)) return 'Already in ' + detail.name
    if (occupied.has(tenantId) || row.groupId) return 'Already in ' + (occupied.get(tenantId) ?? row.group?.name ?? 'another group')
    if (tenantDisplayStatus(row) !== 'Active') return 'Not Active yet'
    if (!grant(row)) return 'No Grant — onboard first'
    if (!row.tin || !participant(row)) return 'Verified TIN and Participant ID required'
    if (candidates.some(other => newMembers.includes(tenantIdOf(other)) && tenantIdOf(other) !== tenantId && (other.tin === row.tin || participant(other) === participant(row)))) return 'A selected member already uses this identity'
    return ''
  }
  const accounts = preview ? commercial.accounts : remote.data?.billingAccounts ?? []
  const billingAccounts = accounts.filter(row => row.tenantId === (dialog?.target?.parentId ?? selectedId) && row.status === 'Active')
  const selectedPlan = preview ? groupBilling({ billingAccountId: payer }, commercial).plan : billingAccounts.find(row => row.id === payer)?.plan
  const parentPaid = billingType === 'parent' && Boolean(!selectedPlan || selectedPlan.code === 'GROUP')
  const entityLimit = selectedPlan?.code === 'GROUP' ? selectedPlan.entities : null
  const tooManyMembers = entityLimit != null && (dialog?.type === 'edit' ? (dialog.target.memberIds?.length ?? dialog.target.members?.length ?? 0) : newMembers.length) + 1 > entityLimit
  const groupAtLimit = billing.plan?.code === 'GROUP' && groupRows.length >= billing.plan.entities
  const editReady = Boolean(name.trim() && billingAccounts.some(row => row.id === payer) && billingType && !tooManyMembers)
  const ready = Boolean(editReady && selected && tenantDisplayStatus(selected) === 'Active' && grant(selected) && !occupied.has(selectedId)
    && newMembers.length >= 2 && checks.length === 3 && newMembers.every(tenantId => {
      const member = candidates.find(row => tenantIdOf(row) === tenantId)
      return member && !memberIssue(member, selected)
    }))
  const invoiceRows = preview ? [parent,...members].filter(Boolean).flatMap(member => previewInvoiceRows(localTenants,null,tenantIdOf(member),retries)) : detail?.invoices ?? []
  const filteredInvoices = invoiceRows.filter(row => !memberFilter || row.tenantId === memberFilter)
  const sum = rows => rows.reduce((total, row) => total + Math.round((Number(row.gross) || 0) * 100), 0) / 100
  const list = preview ? localRows : resourceRows(remote.data).map(row => ({ ...row, id: row.id ?? row.groupId ?? row.uuid }))
  const { q = '', status = '', billing: billingFilter = '' } = Object.fromEntries(params)
  const rowBilling = row => preview ? groupBilling(row, commercial) : row.billing ?? {}
  const rows = list.filter(row => (!status || groupStatus(row) === status)
    && (!billingFilter || Boolean(rowBilling(row).parentPaid) === (billingFilter === 'parent'))
    && [row.name, (row.parent ?? row.parentTenant)?.name ?? row.parentName].some(value => value?.toLowerCase().includes(q.trim().toLowerCase())))
  const filter = (key, value) => setParams(previous => {
    const next = new URLSearchParams(previous)
    if (value) next.set(key, value)
    else next.delete(key)
    return next
  }, { replace: true })
  const monthCount = value => value == null ? '—' : Number(value).toLocaleString('en-AE')
  const subscriptionHref = billing.subscription?.id ? billingUrl('billing-subscriptions', billing.subscription.id) : null
  const rolledUpSubs = preview && !billing.parentPaid ? [...new Map(groupRows.map(tenant => tenantCommercial(commercial, tenantIdOf(tenant)))
    .filter(record => record.subscription).map(record => [record.subscription.id, record])).values()] : billing.subscription ? [billing] : []
  const monthlyRevenue = rolledUpSubs.reduce((total, row) => total + monthlyRate(row.subscription, row.plan), 0)
  const spend = preview ? commercial.invoices.filter(invoice => rolledUpSubs.some(row => row.subscription.id === invoice.subscriptionId)
    && invoice.issued?.startsWith(billingMonth)).reduce((total, invoice) => total + invoice.amount, 0) : billing.currentSpend

  function open(type, row) {
    const target = row && type !== 'unlink' ? row : detail
    setNewMembers([]); setChecks([]); setName(type === 'edit' ? target.name : ''); setReason(''); setError(''); setConfirmed(false)
    setBillingType(type === 'edit' && !target.billParent ? 'separate' : 'parent')
    setPayer(type === 'edit' ? target.billingAccountId ?? '' : '')
    setSelectedId(type === 'edit' ? target.parentId ?? '' : '')
    setDialog({ type, member: type === 'unlink' ? row : null, target })
  }
  function navigate(groupId, selectedTab) { setParams(groupId ? { group: groupId, ...(selectedTab ? { tab: selectedTab } : {}) } : {}) }
  function saveGroup(next) { savePreviewGroups(previewGroupsSnapshot().map(row => row.id === next.id ? next : row)) }
  function audit(action, reason, before, after) { return [{ id: crypto.randomUUID(), action, reason, before, after, actor: account?.name ?? 'Preview Super Admin', at: new Date().toISOString() }] }

  async function submit(event) {
    event.preventDefault()
    if (busy || !mayManage) return
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    const type = dialog.type
    const target = preview && dialog.target ? previewGroupsSnapshot().find(row => row.id === dialog.target.id && !row.removed) : dialog.target
    if (dialog.target && !target) { setError('Group no longer exists.'); return }
    setError('')
    if (type === 'create' && !ready) { setError('Verify at least two eligible members and complete the billing information and checklist.'); return }
    if (['create', 'link'].includes(type) && !selected) { setError('Select an eligible active tenant.'); return }
    if (type === 'edit' && entityLimit != null && (target.memberIds?.length ?? target.members?.length ?? 0) + 1 > entityLimit) { setError(groupLimitMessage); return }
    if (type === 'edit' && (!editReady || !confirmed)) { setError('Verify the billing details and confirm the changes.'); return }
    if (type === 'link' && memberIssue(selected, parent)) { setError(memberIssue(selected, parent)); return }
    if (type === 'link' && selected.tin && selected.tin === parent?.tin) { setError('This is a branch of the parent tenant, not a separate member.'); return }
    if (type === 'link' && (!selected.tin || !parent?.tin || !(selected.participantId ?? selected.participant) || !(parent?.participantId ?? parent?.participant) || (selected.participantId ?? selected.participant) === (parent?.participantId ?? parent?.participant))) {
      setError('The member and parent must have different verified TINs and Participant IDs.')
      return
    }
    if (type === 'delete' && (target.memberIds?.length ?? target.members?.length ?? target.memberCount ?? 0)) { setError('Unlink every member before deleting this group.'); return }
    if ((['unlink', 'delete', 'archive', 'reactivate'].includes(type)) && !values.reason) { setError('Enter a reason.'); return }
    setBusy(true)
    try {
      if (preview) {
        if (type === 'create') {
          const id = crypto.randomUUID()
          const createdAt = new Date().toISOString()
          const current = previewGroupsSnapshot()
          if (current.some(row => !row.removed && [row.parentId, ...row.memberIds].some(tenantId => [selectedId, ...newMembers].includes(tenantId)))) throw new Error('A selected tenant already belongs to a group.')
          const number = 'GRP-' + String(Math.max(1, ...current.map(row => Number(row.number?.replace('GRP-', '')) || 0)) + 1).padStart(3, '0')
          const event = audit('Group created', '', null, { Name: name.trim(), Members: newMembers.length })[0]
          savePreviewGroups([...current, { id, number, name: name.trim(), status: 'Active', parentId: selectedId, memberIds: newMembers, billParent: parentPaid,
            billingAccountId: payer, description: values.description, createdAt, memberJoined: Object.fromEntries(newMembers.map(member => [member, createdAt])), audit: [event] }])
          recordDemoChange({ ...event, resourceId: id, tenantId: selectedId }, 'Group', selected.name)
        }
        else if (type === 'link') changePreviewMembership(group.id, selected, parent, 'link', values.reason || 'Linked from Groups', undefined, billing.plan)
        else if (type === 'unlink') changePreviewMembership(group.id, dialog.member, parent, 'unlink', values.reason)
        else if (type === 'delete') {
          const event = { ...audit('Group deleted', values.reason, { name: target.name, parentId: target.parentId }, { status: 'Deleted' })[0], resourceId: target.id, tenantId: target.parentId }
          saveGroup({ ...target, removed: true, audit: [event, ...(target.audit ?? [])] })
          recordDemoChange(event, 'Group', target.name)
          if (id) navigate()
        }
        else if (type === 'archive' || type === 'reactivate') {
          const status = type === 'archive' ? 'Archived' : 'Active'
          const event = { ...audit(type === 'archive' ? 'Group archived' : 'Group reactivated', values.reason, { Status: groupStatus(target) }, { Status: status })[0], resourceId: target.id, tenantId: target.parentId }
          saveGroup({ ...target, status, audit: [event, ...(target.audit ?? [])] })
          recordDemoChange(event, 'Group', target.name)
        }
        else if (type === 'edit') {
          const next = { ...target, name: name.trim(), description: values.description, billParent: parentPaid, billingAccountId: payer }
          const summary = ({ name, description, billingAccountId, billParent }) => ({ name, description, billingAccountId, billParent })
          const billingChanged = target.billingAccountId !== payer || Boolean(target.billParent) !== parentPaid
          const event = { ...audit(billingChanged ? 'Group billing changed' : 'Group updated', '', summary(target), summary(next))[0], resourceId: target.id, tenantId: target.parentId }
          saveGroup({ ...next, audit: [event, ...(target.audit ?? [])] })
          recordDemoChange(event, 'Group', target.name)
        }
      } else {
        const path = { create: '', edit: '', delete: '', archive: '', reactivate: '', link: '/members', unlink: '/members/' + encodeURIComponent(tenantIdOf(dialog.member ?? {})) + '/unlink' }[type]
        await userRequest((['edit', 'delete', 'archive', 'reactivate'].includes(type) ? groupsApi + '/' + encodeURIComponent(target.id) : endpoint) + path, { data: { ...values, name: name.trim(), ...(['edit', 'delete', 'archive', 'reactivate'].includes(type) ? { action: type } : {}), ...(type === 'edit' ? { billingAccountId: payer, billParent: parentPaid } : {}), ...(type === 'create' ? { parentTenantId: selectedId, memberTenantIds: newMembers, billParent: parentPaid, billingAccountId: payer, verified: checks } : type === 'link' ? { tenantId: selectedId, separateLegalEntity: true } : {}) } })
      }
      setDialog(null)
      setNotice({ create: 'Group created.', link: 'Member linked.', unlink: 'Member unlinked.', edit: 'Group saved.', delete: 'Group removed.', archive: 'Group archived.', reactivate: 'Group reactivated.' }[type])
      refresh((value) => value + 1)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  const linkedCount = row => row.memberIds?.length ?? row.members?.length ?? row.memberCount ?? 0
  const planLabel = row => row.parentPaid ? (row.plan?.name ?? 'Group') + ' plan' : 'Billed separately'
  const listColumns = [
    { id: 'name', label: 'Group Name', render: row => <Link to={groupRoute + '?group=' + encodeURIComponent(row.id)}>{row.name}</Link> },
    { id: 'parent', label: 'Parent Company', render: row => {
      const company = row.parent ?? row.parentTenant
      return company ? <div className="group-cell-stack"><Link to={tenantLink(company)}>{company.name}</Link><small>{tenantDisplayId(company)}</small></div> : row.parentName ?? '—'
    } },
    { id: 'members', label: 'Members', render: row => <div className="group-cell-stack">{countLabel(linkedCount(row))}
      {row.members?.length > 0 && <small>{row.members.slice(0, 2).map(member => member.name).join(', ')}</small>}</div> },
    { id: 'invoices', label: 'Total Invoices', render: row => monthCount(row.invoicesThisMonth) },
    { id: 'billing', label: 'Billing', render: row => {
      const payer = rowBilling(row)
      const cycle = payer.subscription?.cycle ?? payer.plan?.cycle
      const rate = payer.subscription?.rate ?? payer.plan?.price
      return payer.parentPaid ? <div className="group-cell-stack">{payer.account?.name ?? '—'}<small>{planLabel(payer)}{rate == null ? '' : ' · ' + money(rate, payer.plan?.currency) + (cycle === 'Yearly' ? '/year' : '/month')}</small></div> : <span className="tenant-muted">Billed separately</span>
    } },
    { id: 'status', label: 'Status', render: row => <TenantPill value={groupStatus(row)} /> },
    { id: 'actions', label: 'Actions', className: 'group-actions-cell', render: row => mayManage && <div className="tenant-actions group-row-actions">
      <button type="button" className="tenant-row-action" title="Edit" aria-label={'Edit ' + row.name} onClick={() => open('edit', row)}><Pencil size={15} aria-hidden="true" /></button>
      <span title={linkedCount(row) > 0 ? deleteTip : 'Delete'} tabIndex={linkedCount(row) > 0 ? 0 : undefined}><button type="button" className="tenant-row-action" disabled={linkedCount(row) > 0} aria-label={'Delete ' + row.name} onClick={() => open('delete', row)}><Trash2 size={15} aria-hidden="true" /></button></span>
    </div> },
  ]
  const memberColumns = [
    { id: 'name', label: 'Member', render: row => <Link to={tenantLink(row)}>{row.name}</Link> },
    { id: 'number', label: 'Tenant ID', render: tenantDisplayId },
    { id: 'tin', label: 'TIN', render: row => row.tin || '—' },
    { id: 'participantId', label: 'Participant ID', render: row => participant(row) ?? '—' },
    { id: 'role', label: 'Role', render: row => row.groupParent ? 'Parent' : 'Member' },
    { id: 'status', label: 'Status', render: row => <TenantPill value={tenantDisplayStatus(row)} /> },
    { id: 'joined', label: 'Joined', render: row => formatTenantDate(row.groupParent ? detail.createdAt : detail.memberJoined?.[tenantIdOf(row)] ?? row.groupJoinedAt) },
    { id: 'actions', label: 'Actions', className: 'group-actions-cell', render: row => mayManage && !row.groupParent && <button type="button" className="tenant-link-button" aria-label={'Remove ' + row.name} onClick={() => open('unlink', row)}>Remove</button> },
  ]
  const loading = !preview && !remote.data && !remote.error

  return <div className="tenants-view tenant-directory super-tenants group-management">
    {id && <Link className="tenant-back" to={groupRoute}><ArrowLeft size={15} aria-hidden="true" /> Back to groups</Link>}
    {!id ? <PageHeader title="Groups" description="Parent companies and their subsidiaries, billed together."
      actions={mayManage && <button type="button" className="tenant-primary" onClick={() => open('create')}><Plus size={15} aria-hidden="true" /> Create Group</button>} />
      : <PageHeader title={<span className="group-title">{detail?.name ?? 'Groups'}{detail && <TenantPill value={groupStatus(detail)} />}</span>}
        description={detail && ('Group ID: ' + (detail.number ?? detail.groupNumber ?? detail.id))}
        actions={detail && mayManage && <div className="tenant-actions"><button type="button" className="tenant-secondary" onClick={() => open('edit')}>Edit Group</button>
          <details className="group-detail-menu"><summary className="tenant-row-action" aria-label="Group actions"><Ellipsis size={18} aria-hidden="true" /></summary>
            <div className="panel">
              <button type="button" onClick={event => { event.currentTarget.closest('details').open = false; open(groupStatus(detail) === 'Archived' ? 'reactivate' : 'archive') }}>{groupStatus(detail) === 'Archived' ? 'Reactivate Group' : 'Archive Group'}</button>
              <button type="button" disabled={linkedCount(detail) > 0} title={linkedCount(detail) ? deleteTip : undefined} onClick={event => { event.currentTarget.closest('details').open = false; open('delete') }}>Delete Group</button>
            </div>
          </details></div>} />}
    {notice && <p className="company-success" role="status">{notice}</p>}
    {remote.error && <div className="tenant-message"><p role="alert">{remote.error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div>}
    {id && loading && <p className="tenant-message" role="status">Loading group... <span className="tenant-skeleton" /></p>}
    {!id && !remote.error && <>
      <dl className="phase-tenant-kpis four-column-kpis" aria-label="Group totals">{[
        ['Total groups', list.length], ['Parent companies', new Set(list.map(row => row.parentId ?? tenantIdOf(row.parent ?? row.parentTenant ?? {})).filter(Boolean)).size],
        ['Subsidiaries', list.reduce((total, row) => total + linkedCount(row), 0)],
        ['Total invoices', list.reduce((total, row) => total + (Number(row.invoicesThisMonth) || 0), 0)],
      ].map(([label, count]) => <div className="panel" key={label}><dt>{label}</dt><dd>{loading ? '—' : monthCount(count)}</dd></div>)}</dl>
      <section className="panel tenant-list-panel">
        <div className="tenant-filters phase-tenant-filters">
          <AccessSearch label="Search group or parent company" value={q} change={value => filter('q', value)} />
          <label>Status<select value={status} onChange={event => filter('status', event.target.value)}><option value="">All</option><option>Active</option><option>Archived</option></select></label>
          <label>Billing<select value={billingFilter} onChange={event => filter('billing', event.target.value)}><option value="">All</option><option value="parent">Parent-paid</option><option value="separate">Billed separately</option></select></label>
        </div>
        <DataTable className="tenant-table" label="Groups" columns={loading ? listColumns.map(column => ({ ...column, render: () => <span className="tenant-skeleton" /> })) : listColumns}
          rows={loading ? [{ id: 1 }, { id: 2 }, { id: 3 }] : rows}
          emptyMessage={list.length ? 'No groups match these filters.' : <div className="group-empty"><span>No groups yet.</span>{mayManage && <button type="button" className="tenant-secondary" onClick={() => open('create')}>Create Group</button>}</div>} />
      </section>
    </>}
    {id && !loading && !remote.error && !detail && <p className="tenant-message" role="alert">Group not found.</p>}
    {detail && <>
      <dl className="panel group-summary">{[
        ['Parent Company', parent && <Link to={tenantLink(parent)}>{parent.name}</Link>],
        ['Members', countLabel(linkedCount(detail))], ['Total Invoices', monthCount(detail.invoicesThisMonth)],
        ['Billing Account', subscriptionHref ? <Link to={subscriptionHref}>{billing.account?.name ?? 'View subscription'}</Link> : billing.account?.name],
        ['Plan', planLabel(billing)],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
      <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs super-tenant-tabs" aria-label="Group sections">{tabs.map(([value, label]) => <Link key={value} to={'?group=' + encodeURIComponent(id) + '&tab=' + value} aria-current={tab === value ? 'page' : undefined}>{label}</Link>)}</nav>
      <label className="super-tenant-mobile-tabs">Group section<select value={tab} onChange={(event) => navigate(id, event.target.value)}>{tabs.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <div className="tenant-record-content super-tenant-detail-content">
        {tab === 'members' && <>
          <div className="phase-tenant-toolbar"><strong>{countLabel(linkedCount(detail))}</strong>{mayManage && groupStatus(detail) === 'Active' && <button type="button" className="tenant-primary" onClick={() => open('link')}><Plus size={15} aria-hidden="true" /> Add Member</button>}</div>
          <DataTable className="tenant-table" label="Group members" rows={keyRows(groupRows)} columns={memberColumns} emptyMessage="No records yet" />
        </>}
        {tab === 'billing' && <>
          {!billing.parentPaid && <p className="tenant-muted">Billed separately — each member is invoiced on its own plan.</p>}
          {!billing.plan && <p className="tenant-muted">No plan — members can do nothing except buy a plan</p>}
          <dl className="tenant-facts">
            {[
              ['Billing account', billing.account?.name],
              ['Billing type', billing.parentPaid ? 'Parent pays' : 'Each member pays'],
              ['Plan', planLabel(billing)],
              ['Billing cycle', billing.parentPaid ? billing.subscription?.cycle ?? billing.plan?.cycle : 'Per member'],
              ['Invoice count', invoiceRows.length],
              ['Invoice volume', monthCount(detail.invoicesThisMonth)],
              ['Current spend', spend == null ? undefined : money(spend)],
              ['Annual revenue', preview ? money(monthlyRevenue * 12) : billing.annualRevenue],
              ['Monthly revenue', preview ? money(monthlyRevenue) : billing.monthlyRevenue],
              ['Next invoice date', billing.parentPaid ? formatTenantDate(billing.subscription?.nextInvoiceAt ?? billing.subscription?.renewal) : 'Per member'],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}
          </dl>
          <div className="tenant-actions">{subscriptionHref && <Link to={subscriptionHref}>View subscription</Link>}<Link to={billingUrl('billing')}>View billing</Link></div>
        </>}
        {tab === 'invoices' && <>
          <div className="phase-tenant-toolbar"><strong>{filteredInvoices.length} {filteredInvoices.length === 1 ? 'invoice' : 'invoices'}{[...new Set(filteredInvoices.map(row => row.currency).filter(Boolean))].map(currency => ' · ' + money(sum(filteredInvoices.filter(row => row.currency === currency)), currency)).join('')}</strong>
            <small className="tenant-muted">{monthCount(detail.invoicesThisMonth)} usage documents this month · table shows individual invoice records</small></div>
          <div className="tenant-filters"><label>Member<select value={memberFilter} onChange={event => filter('member', event.target.value)}><option value="">All members</option>{groupRows.map(row => <option key={tenantIdOf(row)} value={tenantIdOf(row)}>{row.name}</option>)}</select></label></div>
          <TenantInvoiceTable label="Group invoices" rows={filteredInvoices} listUrl={groupRoute + '?' + params} emptyMessage="No invoices yet." />
        </>}
        {tab === 'audit' && <DataTable className="tenant-table" label="Group audit log" rows={detail.audit ?? []} columns={[
          { id: 'at', label: 'Timestamp', render: row => auditTime(row.at) }, { id: 'actor', label: 'User' }, { id: 'action', label: 'Action' },
          { id: 'entity', label: 'Entity', render: row => row.entity ?? detail.name },
          { id: 'reason', label: 'Details', render: row => <div className="group-cell-stack">{changedFields(row.before, row.after).map(change => <span key={change.id}>{change.field}: {auditValue(change.before)} → {auditValue(change.after)}</span>)}{row.reason && <small>{row.reason}</small>}</div> },
          { id: 'result', label: 'Result', render: row => <TenantPill value={row.result ?? (preview ? 'Success' : undefined)} /> },
        ]} emptyMessage="No group audit events yet." />}
      </div>
    </section></>}
    {dialog && mayManage && <UserDialog title={{ create: 'Create Group', link: 'Add Member', unlink: 'Remove Member', edit: 'Edit Group', delete: 'Delete Group', archive: 'Archive Group', reactivate: 'Reactivate Group' }[dialog.type]}
      className={dialog.type === 'create' ? 'group-editor group-create' : dialog.type === 'edit' ? 'group-editor' : dialog.type === 'delete' ? 'tenant-danger-confirm' : ''}
      label={dialog.type === 'create' ? 'Create Group' : dialog.type === 'edit' ? 'Save Changes' : dialog.type === 'link' ? 'Add Member' : 'Confirm'}
      showClose busy={busy} error={error || candidatesResponse.error?.message} close={() => setDialog(null)} submit={submit}
      submitDisabled={dialog.type === 'create' ? !ready : dialog.type === 'edit' ? !editReady || !confirmed
        : dialog.type === 'link' ? groupAtLimit || !selected || Boolean(memberIssue(selected, parent)) : !reason.trim()}>
      {dialog.type === 'create' && <p className="tenant-muted group-editor-note">A Group links 2 or more separate tenants of one parent for joint billing and a roll-up. Each member keeps its own TIN, Participant ID, Grant and 100-free quota.</p>}
      {['create', 'edit'].includes(dialog.type) && <div className="group-editor-fields">
        <label>Group name<input name="name" placeholder="e.g. Juniper Group" value={name} onChange={event => setName(event.target.value)} required maxLength={120} /></label>
        {dialog.type === 'create' ? <label>Parent company<select required value={selectedId} onChange={event => { setSelectedId(event.target.value); setNewMembers([]); setPayer(''); setChecks([]) }}>
          <option value="">Select active tenant</option>
          {candidates.filter(row => tenantDisplayStatus(row) === 'Active').map(row => <option key={tenantIdOf(row)} value={tenantIdOf(row)}
            disabled={occupied.has(tenantIdOf(row)) || Boolean(row.groupId) || !grant(row) || !row.tin || !participant(row)}>{row.name} · {tenantDisplayId(row)} · TIN {row.tin || '—'}{occupied.has(tenantIdOf(row)) ? ' · Already in ' + occupied.get(tenantIdOf(row)) : ''}</option>)}
        </select></label> : <label>Description (optional)<input name="description" defaultValue={dialog.target?.description ?? ''} maxLength={200} /></label>}
        <label>Billing account<select required value={payer} onChange={event => {
          const id = event.target.value
          const plan = preview ? groupBilling({ billingAccountId: id }, commercial).plan : billingAccounts.find(row => row.id === id)?.plan
          setPayer(id)
          if (plan && plan.code !== 'GROUP') setBillingType('separate')
          setChecks(current => current.filter(item => item !== 2))
        }}><option value="">Select billing account</option>
          {billingAccounts.map(row => {
            const plan = preview ? groupBilling({ billingAccountId: row.id }, commercial).plan : row.plan
            return <option value={row.id} key={row.id}>{row.name} — {plan ? plan.name + ' plan' : 'No plan'}</option>
          })}
        </select></label>
        <fieldset className="group-billing-type"><legend>Billing type</legend>{[['parent', 'Parent pays'], ['separate', 'Each member pays separately']].map(([value, label]) =>
          <label className="tenant-check" key={value}><input type="radio" name="billingType" value={value} checked={billingType === value} required
            disabled={value === 'parent' && Boolean(selectedPlan && selectedPlan.code !== 'GROUP')} onChange={() => { setBillingType(value); setChecks(current => current.filter(item => item !== 2)) }} />{label}</label>)}
          {selectedPlan && selectedPlan.code !== 'GROUP' && <small>Parent-paid billing requires a Group plan.</small>}
        </fieldset>
        {dialog.type === 'create' && <>
          <div className="group-editor-wide group-member-picker">
            <div className="group-member-heading"><label htmlFor="group-member-select">Add Member</label><small className="group-member-count" aria-live="polite">{newMembers.length < 2 ? 'Members: ' + newMembers.length + '/2 minimum' : 'Members: ' + newMembers.length}</small></div>
            <select id="group-member-select" value="" disabled={!selectedId} onChange={event => {
              const id = event.target.value
              if (id) { setNewMembers(current => [...current, id]); setChecks([]) }
            }}><option value="">Select a tenant</option>
              {candidates.filter(row => !newMembers.includes(tenantIdOf(row))).map(row => {
                const issue = memberIssue(row, selected)
                return <option key={tenantIdOf(row)} value={tenantIdOf(row)} disabled={Boolean(issue) || entityLimit != null && newMembers.length + 1 >= entityLimit}>{row.name} · {tenantDisplayId(row)} · TIN {row.tin || '—'} · {tenantDisplayStatus(row)}{issue && ' · ' + issue}</option>
              })}
            </select>
            <div className="group-member-chips">{newMembers.map(id => {
              const row = candidates.find(candidate => tenantIdOf(candidate) === id)
              return <span key={id}>{row?.name} · TIN {row?.tin} · Member <button type="button" aria-label={'Remove ' + row?.name} onClick={() => { setNewMembers(current => current.filter(item => item !== id)); setChecks([]) }}>×</button></span>
            })}</div>
          </div>
          <label className="group-editor-wide">Description (optional)<input name="description" maxLength={200} /></label>
          <fieldset className="group-editor-wide group-checklist"><legend>Verification checklist <small aria-live="polite">{checks.length}/3 checked</small></legend>{[
            'Every member is already a separate Active tenant with its own Grant, TIN and Participant ID.',
            'Every member shares the same parent, verified from the trade licence or parent confirmation.',
            'Who pays the billing is recorded.',
          ].map((label, index) => <label className="tenant-check" key={label}><input type="checkbox" checked={checks.includes(index)}
            onChange={event => setChecks(current => event.target.checked ? [...current, index] : current.filter(item => item !== index))} /> {label}</label>)}</fieldset>
        </>}
        {dialog.type === 'edit' && <label className="tenant-check group-editor-wide"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I confirm these group changes.</label>}
        {(tooManyMembers || dialog.type === 'create' && entityLimit != null && newMembers.length + 1 >= entityLimit) && <p className="form-error group-editor-wide">{groupLimitMessage}</p>}
      </div>}
      {dialog.type === 'link' && <>
        {groupAtLimit && <p className="form-error">{groupLimitMessage}</p>}
        <label>Member tenant<select required value={selectedId} onChange={event => setSelectedId(event.target.value)}><option value="">Select a tenant</option>
          {candidates.map(row => {
            const issue = memberIssue(row, parent)
            return <option key={tenantIdOf(row)} value={tenantIdOf(row)} disabled={Boolean(issue)}>{row.name} · {tenantDisplayId(row)} · TIN {row.tin || '—'} · {tenantDisplayStatus(row)}{issue && ' · ' + issue}</option>
          })}</select></label>
      </>}
      {dialog.type === 'unlink' && <p>Remove {dialog.member.name} from {detail.name}? The tenant will remain in Tenant Management.</p>}
      {dialog.type === 'delete' && <p>Delete {dialog.target.name}? Its {countLabel(linkedCount(dialog.target))} will become ungrouped. Their tenants, invoices and billing are NOT deleted.</p>}
      {dialog.type === 'archive' && <p>Archive {dialog.target.name}? Members will stay linked for history and will be billed separately.</p>}
      {dialog.type === 'reactivate' && <p>Reactivate {dialog.target.name}?</p>}
      {['unlink', 'delete', 'archive', 'reactivate'].includes(dialog.type) && <label>Reason<textarea name="reason" required maxLength={500} rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label>}
    </UserDialog>}
  </div>
}
