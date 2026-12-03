import { juniperGroupMemberAdded } from '../features/tenants/tenantPreviewData.js'
import { previewInvoiceRows, useReportingRetries } from '../features/invoices/invoiceReportingState.js'
import { billingMonth } from '../features/billing/commercialFixtures.js'
import { accountOverage, tenantCommercial } from '../features/billing/commercialModel.js'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import DataTable from '../components/DataTable.jsx'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import { readManagedAccount, userRequest } from '../features/users/api.js'
import TenantInviteDialog from '../features/tenants/TenantInviteDialog.jsx'
import { formatTenantDate } from '../features/tenants/model.js'
import { tenantBase, useLocalTenants } from '../features/tenants/localTenantState.js'
import { groupsApi, isTenantPreview, resourceRows, tenantDisplayStatus, tenantIdOf, tenantsApi, useTenantResource } from '../features/tenants/tenantFlowData.js'
import { TenantPill } from './TenantsPage.jsx'

const groupStorage = 'asp-local-group-preview'
const tabs = [['members', 'Members'], ['billing', 'Billing'], ['invoices', 'Invoices'], ['audit', 'Audit Log']]
const keyRows = (rows) => rows.map((row, index) => ({ ...row, id: tenantIdOf(row) ?? index }))
const groupRoute = '/super-admin/groups'
const tenantLink = (row) => tenantBase + '/' + encodeURIComponent(tenantIdOf(row))
const usedQuota = (row) => row.quotaUsed ?? (typeof row.usage?.sent === 'number' && typeof row.usage?.received === 'number' ? row.usage.sent + row.usage.received : null)

export default function TenantGroupsPage() {
  const [params, setParams] = useSearchParams()
  const [groups, setGroups] = useState(() => {
    let saved = []
    try { saved = JSON.parse(sessionStorage.getItem(groupStorage) ?? '[]') } catch { /* Start with existing billing membership. */ }
    const account = readCommercial().accounts.find(row => row.id === 'DEMO-BA-01')
    const initial = account && { id: account.id, name: 'Juniper group', parentId: account.tenantId, memberIds: account.entityIds.filter(id => id !== account.tenantId), createdAt: account.createdAt, audit: [juniperGroupMemberAdded], billParent: true }
    return initial && !saved.some(row => row.id === initial.id) ? [initial, ...saved] : saved
  })
  const [revision, refresh] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const preview = isTenantPreview()
  const account = readManagedAccount()
  const mayManage = preview || account?.permissions?.includes('tenants:update')
  const mayInvite = preview || account?.permissions?.includes('tenants:onboard')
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
  const parentBilling = preview && parent ? tenantCommercial(commercial, tenantIdOf(parent)) : null
  const groupUsage = parentBilling ? accountOverage(commercial, parentBilling.account, parentBilling.plan, billingMonth) : null
  const candidateParams = new URLSearchParams({ search: query, status: 'Active', page: '1', limit: '50' })
  const candidatesResponse = useTenantResource(!preview && ['create', 'link'].includes(dialog?.type) ? tenantsApi + '?' + candidateParams : null, revision)
  const occupied = new Set(groups.filter((item) => !item.removed && item.id !== id).flatMap((item) => [item.parentId, ...item.memberIds]))
  const candidates = (preview ? localTenants : resourceRows(candidatesResponse.data)).filter((row) => tenantDisplayStatus(row) === 'Active' &&
    (dialog?.type !== 'edit' || tenantIdOf(row) === detail?.parentId || (!occupied.has(tenantIdOf(row)) && !members.some((member) => tenantIdOf(member) === tenantIdOf(row) || !member.tin || member.tin === row.tin) && (!members.length || row.tin))) &&
    (!preview || String(row.legalName ?? row.name).toLowerCase().includes(query.trim().toLowerCase())) &&
    (dialog?.type !== 'link' || (tenantIdOf(row) !== (detail?.parentId ?? tenantIdOf(parent ?? {})) && !occupied.has(tenantIdOf(row)) && !row.groupId && !members.some((member) => tenantIdOf(member) === tenantIdOf(row)))))
  const selected = candidates.find((row) => tenantIdOf(row) === selectedId)
  const invoiceRows = preview ? [parent,...members].filter(Boolean).flatMap(member => previewInvoiceRows(localTenants,null,tenantIdOf(member),retries).map(row=>({...row,memberName:member.name,amount:row.gross == null ? '—' : [row.gross,row.currency].filter(Boolean).join(' ')}))) : detail?.invoices ?? []
  const list = preview ? localRows : keyRows(resourceRows(remote.data))

  function open(type, member) { setDialog({ type, member }); setError(''); setQuery(''); setSelectedId(type === 'edit' ? detail?.parentId ?? '' : '') }
  function navigate(groupId, selectedTab) { setParams(groupId ? { group: groupId, ...(selectedTab ? { tab: selectedTab } : {}) } : {}) }
  function store(next) { setGroups(next); try { sessionStorage.setItem(groupStorage, JSON.stringify(next)) } catch { /* Keep current state. */ } }
  function saveGroup(next) { store(groups.map((row) => row.id === next.id ? next : row)) }
  function audit(action, reason, before, after) { return [{ id: crypto.randomUUID(), action, reason, before, after, actor: account?.name ?? 'Local Super Admin', at: new Date().toISOString() }, ...(group?.audit ?? [])] }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]))
    const type = dialog.type
    setError('')
    if (['create', 'link', 'edit'].includes(type) && !selected) { setError('Select an eligible active tenant.'); return }
    if (['create', 'edit'].includes(type) && !values.name) { setError('Enter a group name.'); return }
    if (type === 'link' && selected.tin && selected.tin === parent?.tin) { setError('This is a branch of the parent tenant, not a separate member.'); return }
    if (type === 'link' && (!selected.tin || !parent?.tin || !(selected.participantId ?? selected.participant) || !(parent?.participantId ?? parent?.participant) || (selected.participantId ?? selected.participant) === (parent?.participantId ?? parent?.participant))) {
      setError('The member and parent must have different verified TINs and Participant IDs.')
      return
    }
    if (type === 'delete' && (!preview || group.memberIds.length)) { setError('Unlink every member before deleting this group.'); return }
    if ((['unlink', 'billing', 'delete'].includes(type) || (type === 'edit' && selectedId !== group.parentId)) && !values.reason) { setError('Enter a reason.'); return }
    setBusy(true)
    try {
      if (preview) {
        if (type === 'create') store([...groups, { id: crypto.randomUUID(), name: values.name, parentId: selectedId, memberIds: [], billParent: true, createdAt: new Date().toISOString(), audit: audit('Group created') }])
        else if (type === 'link') saveGroup({ ...group, memberIds: [...group.memberIds, selectedId], audit: audit('Member linked', selected.name) })
        else if (type === 'unlink') saveGroup({ ...group, memberIds: group.memberIds.filter((item) => item !== tenantIdOf(dialog.member)), audit: audit('Member unlinked', values.reason) })
        else if (type === 'delete') { saveGroup({ ...group, removed: true, audit: audit('Group removed', values.reason, { name: group.name, parentId: group.parentId }, 'Removed') }); navigate() }
        else if (type === 'edit') saveGroup({ ...group, name: values.name, parentId: selectedId, audit: audit('Group updated', values.reason || 'Name updated', { name: group.name, parentId: group.parentId }, { name: values.name, parentId: selectedId }) })
        else if (type === 'billing') saveGroup({ ...group, billParent: !group.billParent, audit: audit('Billing preference changed', values.reason) })
      } else {
        const path = { create: '', link: '/members', unlink: '/members/' + encodeURIComponent(tenantIdOf(dialog.member ?? {})) + '/unlink', billing: '/billing' }[type]
        await userRequest(endpoint + path, { data: { ...values, ...(type === 'create' ? { parentTenantId: selectedId } : type === 'link' ? { tenantId: selectedId, separateLegalEntity: true } : type === 'billing' ? { billParent: !detail.billParent } : {}) } })
      }
      setDialog(null)
      setNotice({ create: 'Group created.', link: 'Member linked.', unlink: 'Member unlinked.', billing: 'Billing preference saved.', edit: 'Group saved.', delete: 'Group removed.' }[type])
      refresh((value) => value + 1)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  const listColumns = [
    { id: 'name', label: 'Group Name', render: (row) => <div className="super-tenant-row-name"><strong>{row.name}</strong><Link to={groupRoute + '?group=' + encodeURIComponent(row.id)} aria-label={'View ' + row.name}>View</Link></div> }, { id: 'parent', label: 'Parent Tenant', render: (row) => (row.parent ?? row.parentTenant)?.name ?? row.parentName },
    { id: 'members', label: 'Members', render: (row) => row.memberCount ?? row.members?.length ?? 0 },
    { id: 'invoices', label: 'Total Usage This Month', render: (row) => row.invoicesThisMonth ?? '—' },
    { id: 'createdAt', label: 'Created Date', render: (row) => formatTenantDate(row.createdAt) },
  ]
  const memberColumns = [
    { id: 'name', label: 'Member Name', render: row => <>{row.name} <small>{row.groupParent ? 'Parent' : 'Member'}</small></> }, { id: 'tin', label: 'TIN', render: row => row.tin || '—' },
    { id: 'participant', label: 'Participant ID', render: (row) => row.participantId || row.participant || '—' },
    { id: 'grant', label: 'Grant Status', render: (row) => <TenantPill value={row.grant?.status ?? row.grantStatus} /> },
    { id: 'invoices', label: 'Usage This Month', render: (row) => row.invoicesThisMonth ?? row.invoices ?? '—' },
    { id: 'quota', label: 'Quota Used', render: (row) => usedQuota(row) == null ? '—' : usedQuota(row) },
    { id: 'actions', label: 'Actions', render: (row) => <div className="tenant-actions"><Link to={tenantLink(row)}>View Tenant</Link>{mayManage && !row.groupParent && <button type="button" className="tenant-link-button" onClick={() => open('unlink', row)}>Unlink Member</button>}</div> },
  ]
  const loading = !preview && !remote.data && !remote.error

  return <div className="tenants-view tenant-directory super-tenants">
    {id && <Link className="tenant-back" to={groupRoute}><ArrowLeft size={15} aria-hidden="true" /> Back to groups</Link>}
    <header className="page-heading"><div><h1>{detail?.name ?? 'Groups'}</h1>{parent && <p>Parent tenant <Link to={tenantLink(parent)}>{parent.name}</Link> · {detail.memberCount ?? members.length} members</p>}</div>
      {!id && mayManage && <button type="button" className="tenant-primary" onClick={() => open('create')}><Plus size={15} aria-hidden="true" /> Create Group</button>}
      {detail && <div className="tenant-actions">{preview && mayManage && <><button type="button" className="tenant-secondary" onClick={() => open('edit')}>Edit Group</button><button type="button" className="tenant-secondary" disabled={members.length > 0} title={members.length ? 'Unlink all members before deleting the group' : undefined} onClick={() => open('delete')}>Delete Group</button></>}{mayInvite && <button type="button" className="tenant-secondary" onClick={() => open('invite')}>Invite Subsidiary</button>}{mayManage && <button type="button" className="tenant-primary" onClick={() => open('link')}>Link Member</button>}</div>}
    </header>
    {notice && <p className="company-success" role="status">{notice}</p>}
    {remote.error && <div className="tenant-message"><p role="alert">{remote.error.message}</p><button type="button" className="tenant-secondary" onClick={() => refresh((value) => value + 1)}>Retry</button></div>}
    {id && loading && <p className="tenant-message" role="status">Loading group... <span className="tenant-skeleton" /></p>}
    {!id && !remote.error && <section className="panel tenant-section">
      <DataTable className="tenant-table" label="Groups" columns={loading ? listColumns.map((column) => ({ ...column, render: () => <span className="tenant-skeleton" /> })) : listColumns} rows={loading ? [{ id: 1 }, { id: 2 }, { id: 3 }] : list} emptyMessage={<span>No groups yet. {mayManage && <button type="button" className="tenant-link-button" onClick={() => open('create')}>Create Group</button>}</span>} />
    </section>}
    {id && !loading && !remote.error && !detail && <p className="tenant-message" role="alert">Group not found.</p>}
    {detail && <section className="panel tenant-record-body">
      <nav className="tenant-detail-tabs super-tenant-tabs" aria-label="Group sections">{tabs.map(([value, label]) => <Link key={value} to={'?group=' + encodeURIComponent(id) + '&tab=' + value} aria-current={tab === value ? 'page' : undefined}>{label}</Link>)}</nav>
      <label className="super-tenant-mobile-tabs">Group section<select value={tab} onChange={(event) => navigate(id, event.target.value)}>{tabs.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <div className="tenant-record-content super-tenant-detail-content">
        {tab === 'members' && <DataTable className="tenant-table" label="Group members" rows={keyRows(groupRows)} columns={memberColumns} emptyMessage="No members linked. Use Link Member to add an existing tenant." />}
        {tab === 'billing' && <>
          <label className="tenant-check"><input type="checkbox" checked={Boolean(detail.billParent)} disabled={!mayManage} onChange={() => open('billing')} /> Bill parent for the group</label>
          {groupUsage && <p>Billing account usage · {groupUsage.total.toLocaleString('en-AE')}/{groupUsage.limit.toLocaleString('en-AE')} {groupUsage.excess > 0 && <><TenantPill value="Over limit" /> Sending is blocked. Receiving continues.</>}</p>}
          <DataTable className="tenant-table" label="Usage per member" rows={keyRows(groupRows)} columns={[memberColumns[0], memberColumns[4]]} emptyMessage="No member usage to display." />
        </>}
        {tab === 'invoices' && <>
          <div className="tenant-filters"><label>Member<select value={memberFilter} onChange={(event) => setParams({ group: id, tab: 'invoices', ...(event.target.value ? { member: event.target.value } : {}) })}><option value="">All members</option>{groupRows.map((row) => <option key={tenantIdOf(row)} value={tenantIdOf(row)}>{row.name}</option>)}</select></label></div>
          <DataTable className="tenant-table" label="Group invoices" rows={invoiceRows.filter((row) => !memberFilter || row.tenantId === memberFilter).map((row, index) => ({ ...row, id: (row.tenantId ?? '') + ':' + (row.uuid ?? row.id ?? index) }))} columns={[
            { id: 'number', label: 'Invoice Number', render: (row) => row.number ?? row.invoiceNumber ?? '—' }, { id: 'memberName', label: 'Member' }, { id: 'direction', label: 'Direction' }, { id: 'amount', label: 'Amount' }, { id: 'exchange', label: 'Peppol', render: row => <TenantPill value={row.exchange} /> }, { id: 'reporting', label: 'FTA / TDD', render: row => <TenantPill value={row.reporting} /> }, { id: 'issuedAt', label: 'Date', render: (row) => formatTenantDate(row.issuedAt ?? row.issued) },
          ]} emptyMessage="No invoices match this member filter." />
        </>}
        {tab === 'audit' && <DataTable className="tenant-table" label="Group audit log" rows={keyRows(detail.audit ?? [])} columns={[{ id: 'at', label: 'Date/Time', render: row=>formatTenantDate(row.at) }, { id: 'actor', label: 'Actor' }, { id: 'action', label: 'Action' }, { id: 'reason', label: 'Details', render: row => row.reason ?? row.after?.member ?? '—' }]} emptyMessage="No group audit events yet." />}
      </div>
    </section>}
    {dialog?.type === 'invite' && <TenantInviteDialog initialType="Subsidiary" close={() => setDialog(null)} saved={(message) => { setDialog(null); setNotice(message) }} />}
    {dialog && dialog.type !== 'invite' && <UserDialog title={{ create: 'Create Group', link: 'Link Member', unlink: 'Unlink Member', billing: 'Change Billing Preference', edit: 'Edit Group', delete: 'Delete Group' }[dialog.type]} label={dialog.type === 'create' ? 'Create Group' : dialog.type === 'link' ? 'Link Member' : 'Confirm'} busy={busy} error={error || candidatesResponse.error?.message} close={() => setDialog(null)} submit={submit}>
      {['create', 'edit'].includes(dialog.type) && <label>Group name<input name="name" defaultValue={dialog.type === 'edit' ? detail.name : ''} required maxLength={120} /></label>}
      {['create', 'link', 'edit'].includes(dialog.type) && <>
        <label>Find an active tenant<input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedId('') }} /></label>
        <label>{dialog.type === 'link' ? 'Member tenant' : 'Parent tenant'}<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} required><option value="">Select active tenant</option>{candidates.map((row) => <option key={tenantIdOf(row)} value={tenantIdOf(row)}>{row.legalName ?? row.name}{dialog.type === 'link' ? ' · TIN ' + (row.tin || '—') + ' · Participant ID ' + ((row.participantId ?? row.participant) || '—') : ''}</option>)}</select></label>
      </>}
      {dialog.type === 'create' && <p className="tenant-muted">The parent tenant pays the bill. The group does not have its own TIN or Participant ID.</p>}
      {dialog.type === 'unlink' && <p>Unlink {dialog.member.name} from {detail.name}?</p>}
      {dialog.type === 'delete' && <p>Remove {detail.name}?</p>}
      {(['unlink', 'billing', 'delete'].includes(dialog.type) || (dialog.type === 'edit' && selectedId !== detail.parentId)) && <label>Reason<textarea name="reason" required maxLength={500} rows={3} /></label>}
    </UserDialog>}
  </div>
}
