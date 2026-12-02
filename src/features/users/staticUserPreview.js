import { permissionLabel } from './PermissionAccordion.jsx'
import { permissionGroups, standardRoles } from './rolePreviewData.js'
import { readCommercial } from '../billing/commercialPreview.js'
import { tenantCommercial } from '../billing/commercialModel.js'
import { readLocalTenantState } from '../tenants/localTenantState.js'

import { previewPeople } from './previewPeople.js'

export function staticUserRequest(path) {
  const [route,query] = path.split('?')
  const filters = new URLSearchParams(query)
  const organizations = readLocalTenantState().filter(row=>row.legalEntityId).map(row=>({id:row.id,name:row.name,status:row.status,type:row.type}))
  const users = previewPeople.map(user=>({ ...user, invitedAt:user.createdAt, invitationStatus: user.status === 'Invited' ? user.inviteExpires > Date.now() ? 'Pending' : 'Expired' : undefined, organizationName:organizations.find(row=>row.id===user.tenantId)?.name }))
  const capabilities = { invite:false, sessions:false, actions:[] }
  if (route === 'roles') {
    const tenant = filters.get('tenant')
    return { actorId: 'preview-admin', title: organizations.find(row => row.id === tenant)?.name ?? 'Platform', capabilities: {},
      catalog: permissionGroups.map(group => ({name:group.name, items:group.codes.map(code => [code, permissionLabel(code, group.name)])})),
      roles: standardRoles.filter(role => role.scope === (tenant ? 'tenant' : 'platform')).map(role => ({
        ...role, standard:true, status:'Active', createdAt:role.created, updatedAt:role.created,
        assignments: users.filter(user => user.role === role.name && (user.tenantId ?? null) === tenant).map(user => ({
          userId:user.id, userName:user.name, email:user.email, organization:user.organizationName ?? 'Platform', status:user.status, mfa:user.mfa,
        })),
      })),
    }
  }
  if (route.startsWith('users/')) {
    const user = users.find(row=>row.id===decodeURIComponent(route.slice(6)) && (row.tenantId ?? '')===(filters.get('tenant') ?? ''))
    if (!user) throw new Error('Demo user unavailable.')
    const role = standardRoles.find(row => row.name === user.role && row.scope === (user.tenantId ? 'tenant' : 'platform'))
    const tenant = organizations.find(row => row.id === user.tenantId)
    const plan = user.tenantId ? tenantCommercial(readCommercial(),user.tenantId).plan : undefined
    const hasIntegration = plan?.features?.some(feature => ['API access','ERP integration','SFTP'].includes(feature))
    const effective = permissionGroups.map(group => ({ name:group.name, items:group.codes.map(code => {
      const reason = user.mfa !== 'On' ? 'MFA off' : ['Suspended','Archived'].includes(tenant?.status) ? 'Tenant suspended' : user.tenantId && !tenant ? 'Tenant record unavailable' : user.status !== 'Active' ? 'Account inactive' : user.tenantId && code.startsWith('integrations:') && !hasIntegration ? 'Not in plan' : !role?.permissions.includes(code) ? 'Role does not grant this permission' : null
      return { code, label:permissionLabel(code,group.name), granted:!reason, reason }
    }) }))
    return { user, capabilities, rolePermissionCount:role?.permissions.length, loginHistory:[], assignments:role ? [{role:role.name, roleId:role.id}] : [], effective, acrossTenants:user.tenantId ? [{ id:user.id, tenantId:user.tenantId, tenant:user.organizationName, roles:[user.role] }] : [] }
  }
  const scope = filters.get('tenant')
  if (route!=='directory' && route!=='users') throw new Error('This action is unavailable in the static preview.')
  const invitations = filters.get('view')==='invitations'
  const search = (filters.get('q') ?? '').trim().toLowerCase()
  const matches = users.filter(row=>(route!=='users' || (row.tenantId ?? null) === scope) && (!invitations || row.invitationStatus) &&
    (!filters.get('audience') || (filters.get('audience') === 'tenant') === Boolean(row.tenantId)) &&
    (!filters.get('type') || filters.get('type')===row.userType) &&
    (!filters.get('org') || filters.get('org')===(row.tenantId ?? 'platform')) &&
    (!filters.get('role') || filters.get('role')===row.role) &&
    (!filters.get('status') || filters.get('status')===(invitations?row.invitationStatus:row.status)) &&
    (invitations || !filters.get('verified') || (filters.get('verified')==='yes')===Boolean(row.emailVerified)) &&
    [row.name,row.email,row.userId,row.organizationName].some(value=>String(value ?? '').toLowerCase().includes(search)))
  const pages = Math.max(1,Math.ceil(matches.length/10))
  const page = Math.min(pages,Math.max(1,Math.floor(Number(filters.get('page'))||1)))
  return {
    rows:matches.slice((page-1)*10,page*10),total:matches.length,pages,page,capabilities,organizations,roles:[...new Set(users.map(row=>row.role))],
    summary:{ total:users.length, active:users.filter(row=>row.status==='Active').length,pending:users.filter(row=>row.status==='Invited').length,suspended:users.filter(row=>row.status==='Suspended').length },
  }
}
