import { useState } from 'react'
import { Link } from 'react-router-dom'
import { userRequest } from '../users/api.js'
import { UserDialog } from '../users/UserAdminControls.jsx'
import { readCommercial } from '../billing/commercialPreview.js'
import { activeGroups, changePreviewMembership, groupBilling, groupFor, groupHref, groupStatus, usePreviewGroups } from './groupMembership.js'
import { formatTenantDate } from './model.js'
import { groupsApi, resourceRows, tenantDisplayStatus, useTenantResource } from './tenantFlowData.js'

export default function GroupMembershipCard({ tenant, tenantId, tenants, preview, canManage, revision, saved }) {
  const local = usePreviewGroups()
  const remote = useTenantResource(preview ? null : groupsApi, revision)
  const groups = preview ? activeGroups(local) : resourceRows(remote.data)
  const group = preview ? groupFor(groups, tenantId) : groups.find(row => row.id === (tenant.groupId ?? tenant.group?.id)) ?? tenant.group
  const parent = group && group.parentId === tenantId
  const members = group?.members ?? (group?.memberIds ?? []).map(id => tenants.find(row => row.id === id)).filter(Boolean)
  const joined = parent ? group.createdAt : group?.memberJoined?.[tenantId] ?? tenant.groupJoinedAt
  const [action, setAction] = useState('')
  const [selected, select] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canLink = canManage && !group && tenantDisplayStatus(tenant) === 'Active'
  function open(next) { setError(''); setReason(''); select(''); setAction(next) }
  async function submit(event) {
    event.preventDefault()
    const id = action === 'link' ? selected : group?.id
    if (busy || !id || !reason.trim()) return
    setBusy(true)
    try {
      if (preview) {
        const target = groups.find(row => row.id === id)
        changePreviewMembership(id, tenant, tenants.find(row => row.id === target?.parentId), action, reason, undefined, groupBilling(target, readCommercial()).plan)
      } else {
        await userRequest(groupsApi + '/' + encodeURIComponent(id) + '/members' + (action === 'unlink' ? '/' + encodeURIComponent(tenantId) + '/unlink' : ''),
          { data: { tenantId, reason: reason.trim(), ...(action === 'link' ? { separateLegalEntity: true } : {}) } })
      }
      setAction('')
      saved(action === 'link' ? 'Tenant linked to group.' : 'Tenant removed from group.')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <section className="panel tenant-record-content">
    <h3>Group Membership</h3>
    <dl className="tenant-facts">
      <div><dt>Part of group</dt><dd>{group ? <Link to={groupHref(group.id)}>{group.name}</Link> : '—'}</dd></div>
      <div><dt>Role</dt><dd>{group ? parent ? 'Parent' : 'Member' : '—'}</dd></div>
      <div><dt>Joined group</dt><dd>{formatTenantDate(joined)}</dd></div>
    </dl>
    {parent && members.length > 0 && <ul>{members.map(row => <li key={row.id}><Link to={'/super-admin/tenants/' + encodeURIComponent(row.id)}>{row.name}</Link> · TIN {row.tin || '—'}</li>)}</ul>}
    {canLink && <button type="button" className="tenant-secondary" onClick={() => open('link')}>Link to Group</button>}
    {canManage && group && !parent && <button type="button" className="tenant-secondary" onClick={() => open('unlink')}>Remove from Group</button>}
    {action && <UserDialog title={action === 'link' ? 'Link to Group' : 'Remove from Group'} label="Confirm" showClose close={() => setAction('')}
      busy={busy} error={error} submit={submit} submitDisabled={!reason.trim() || action === 'link' && !selected}>
      {action === 'link' && <label>Group<select required value={selected} onChange={event => select(event.target.value)}>
        <option value="">Select group</option>{groups.filter(row => groupStatus(row) !== 'Archived').map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>}
      <label>Reason<textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
    </UserDialog>}
  </section>
}

