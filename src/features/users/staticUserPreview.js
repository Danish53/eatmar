import { permissionLabel } from './PermissionAccordion.jsx'
import { permissionGroups, standardRoles } from './rolePreviewData.js'
import { readCommercial } from '../billing/commercialPreview.js'
import { tenantCommercial } from '../billing/commercialModel.js'
import { readLocalTenantState } from '../tenants/localTenantState.js'

import { readDemoChanges, recordDemoChange } from './demoAudit.js'
import { demoUsers, saveDemoUser, previewSeats } from './previewPeople.js'

const rolesKey = 'asp-demo-custom-roles'
const invitesKey = 'asp-demo-user-invites'
const read = (key, fallback) => { try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback } catch { return fallback } }
function event(action,before,after,tenantId,reason) {
  recordDemoChange({id:crypto.randomUUID(),at:new Date().toISOString(),actor:'Preview Super Admin',actorEmail:'superadmin@example.test',action,before,after,tenantId,resourceId:after?.id ?? before?.id,reason},'User',readLocalTenantState().find(row=>row.id===tenantId)?.name)
}

export function staticUserRequest(path, data) {
  const [route,query] = path.split('?')
  const filters = new URLSearchParams(query)
  const organizations = readLocalTenantState().filter(row=>row.legalEntityId).map(row=>({id:row.id,name:row.name,status:row.grant?.status === 'Revoked' ? 'Disconnected' : row.status,type:row.type}))
  const invites = read(invitesKey,{})
  const users = demoUsers().map(person=>{
    const user = {...person,...invites[person.id]}
    return {...user, invitedAt:user.invitedAt ?? user.createdAt,
      invitationStatus:user.status==='Invited' ? user.inviteExpires>Date.now() ? 'Pending' : 'Expired' : user.invitationStatus,
      canManageInvitation:user.status==='Invited', organizationName:organizations.find(row=>row.id===user.tenantId)?.name}
  })
  const customRoles = read(rolesKey,[])
  const tenant = filters.get('tenant')
  if (data?.action === 'replace' && route.startsWith('roles/')) {
    const user = users.find(row => row.id === data.userId && (row.tenantId ?? null) === tenant)
    const roleId = decodeURIComponent(route.slice(6))
    const role = [...standardRoles.filter(row => row.scope === (tenant ? 'tenant' : 'platform')), ...customRoles.filter(row => row.tenantId === tenant && row.status === 'Active')].find(row => row.id === roleId)
    const reason = data.reason?.trim()
    if (!user || !role || !reason || user.role === role.name) throw new Error('Choose a different assigned role and enter a reason.')
    if (user.role === 'Super Admin' && user.status === 'Active' && users.filter(row => !row.tenantId && row.role === 'Super Admin' && row.status === 'Active').length <= 1) throw new Error('At least one Active Super Admin must remain.')
    if (user.id === 'preview-admin') throw new Error('Your own role cannot be changed here.')
    sessionStorage.setItem(invitesKey, JSON.stringify({ ...invites, [user.id]: { ...invites[user.id], role: role.name } }))
    event('User role assigned', { id: user.id, Role: user.role }, { id: user.id, Role: role.name }, tenant, reason)
    return {}
  }
  if (data && /^roles(?:\/[^/]+)?$/.test(route)) {
    const id = route.includes('/') ? decodeURIComponent(route.slice(6)) : null
    const previous = customRoles.find(role=>role.id===id && role.tenantId===tenant)
    if (id && !previous) throw new Error('System roles cannot be edited or deleted.')
    if (data.action) {
      if (data.action==='delete' && previous && users.some(user=>(user.tenantId ?? null)===tenant && user.role===previous.name)) throw new Error('Remove assigned users before deleting this role.')
      if (!previous || !['activate','deactivate','delete'].includes(data.action) || !data.reason?.trim()) throw new Error('Enter a reason for a valid role action.')
      const next = data.action === 'delete' ? null : {...previous,status:data.action==='activate'?'Active':'Inactive',updatedAt:new Date().toISOString()}
      sessionStorage.setItem(rolesKey,JSON.stringify(customRoles.flatMap(item=>item.id!==id?[item]:next?[next]:[])))
      event(({activate:'Role activated',deactivate:'Role deactivated',delete:'Role deleted'})[data.action],previous,next,tenant,data.reason)
      return {}
    }
    const name = data.name?.trim()
    if (!name) throw new Error('Enter a role name.')
    const inScope = [...standardRoles.filter(role=>role.scope===(tenant?'tenant':'platform')), ...customRoles.filter(role=>role.tenantId===tenant)]
    if (inScope.some(role=>role.id!==id && role.name.toLowerCase()===name.toLowerCase())) throw new Error('A role with this name already exists.')
    const known = new Set(permissionGroups.flatMap(group=>group.codes))
    const at = new Date().toISOString()
    const next = {id:id ?? crypto.randomUUID(),name,description:data.description ?? '',permissions:[...new Set((data.permissions ?? []).filter(code=>known.has(code)))],
      status:previous?.status ?? 'Active',tenantId:tenant,createdAt:previous?.createdAt ?? at,updatedAt:at,standard:false,assignments:[]}
    sessionStorage.setItem(rolesKey,JSON.stringify([...customRoles.filter(role=>role.id!==id),next]))
    event(id?'Role edited':data.copy?'Role copied':'Role created',previous,next,tenant,data.reason)
    return {}
  }
  const tenantRecord = organizations.find(row=>row.id===tenant)
  const tenantPlan = tenantRecord && tenantCommercial(readCommercial(),tenant)
  const canInvite = tenantRecord?.status==='Active' && tenantPlan?.plan && ['Active','Past due'].includes(tenantPlan.subscription?.status)
  const assignableRoles = standardRoles.filter(role=>role.scope===(tenant ? 'tenant' : 'platform'))
  if (data && route==='users') {
    if (tenant && !canInvite) throw new Error('Activate a plan before inviting users.')
    if (tenant && previewSeats(tenant)>=tenantPlan.plan.users) {
      const planName = tenantPlan.plan.name
      throw new Error('User limit reached for the '+planName+' plan ('+tenantPlan.plan.users+' users).'+(planName==='Starter'?' Upgrade to Group for 25 users.':''))
    }
    const name=data.name?.trim(), email=data.email?.trim().toLowerCase()
    if (!name || !email || !/^\S+@[^\s@]+\.\S+$/.test(email)) throw new Error('Enter a valid name and email.')
    if (users.some(row=>row.email===email && (row.tenantId ?? null)===tenant)) throw new Error('A user with this email already exists in this tenant.')
    const role=assignableRoles.find(item=>item.id===data.role)
    if (!role) throw new Error('Select a role for this portal.')
    const user={id:crypto.randomUUID(),userId:'DEMO-'+crypto.randomUUID().slice(0,8),name,email,role:role.name,tenantId:tenant,
      userType:tenant ? role.name==='Tenant Admin'?'Tenant Admin':'Tenant User' : role.name==='Super Admin'?'Platform Super Admin':'Platform Staff',mfa:'Off',status:'Invited',createdAt:new Date().toISOString(),inviteExpires:Date.now()+2*3_600_000}
    saveDemoUser(user)
    event('Invitation issued',null,{id:user.id,user:name,role:role.name,status:'Pending invitation'},tenant,data.message?.trim() || 'Invited to the assigned portal.')
    return {user}
  }
  if (data && route.startsWith('users/') && ['suspend', 'deactivate', 'reactivate'].includes(data.action)) {
    const user = users.find(row => row.id === decodeURIComponent(route.slice(6)) && (row.tenantId ?? null) === tenant)
    const reason = data.reason?.trim()
    if (!user || !reason) throw new Error('Enter a reason for an eligible user.')
    if (user.role === 'Super Admin' && user.status === 'Active' && data.action !== 'reactivate' && users.filter(row => !row.tenantId && row.role === 'Super Admin' && row.status === 'Active').length <= 1) throw new Error('At least one Active Super Admin must remain.')
    if (user.id === 'preview-admin' && data.action !== 'reactivate') throw new Error('You cannot suspend or deactivate your own account.')
    if (data.action === 'reactivate' ? user.status !== 'Suspended' : !['Active', 'Suspended'].includes(user.status)) throw new Error('Choose a valid user status change.')
    const status = { suspend: 'Suspended', deactivate: 'Deactivated', reactivate: 'Active' }[data.action]
    sessionStorage.setItem(invitesKey, JSON.stringify({ ...invites, [user.id]: { ...invites[user.id], status } }))
    event({ suspend: 'User suspended', deactivate: 'User deactivated', reactivate: 'User reactivated' }[data.action], { id: user.id, Status: user.status }, { id: user.id, Status: status }, tenant, reason)
    return {}
  }
  if (data && route.startsWith('users/') && ['resend-invitation','revoke-invitation'].includes(data.action)) {
    const user = users.find(row=>row.id===decodeURIComponent(route.slice(6)) && (row.tenantId ?? null)===tenant)
    if (!user?.canManageInvitation || !data.reason?.trim()) throw new Error('Enter a reason for an eligible invitation.')
    const resend = data.action==='resend-invitation'
    const next = resend ? { invitedAt:new Date().toISOString(),inviteExpires:Date.now()+2*3_600_000 } : {status:'Deactivated',invitationStatus:'Revoked'}
    sessionStorage.setItem(invitesKey,JSON.stringify({...invites,[user.id]:next}))
    event(resend?'Invitation resent':'Invitation revoked',{id:user.id,user:user.name,invitationStatus:user.invitationStatus},{id:user.id,user:user.name,invitationStatus:resend?'Pending':'Revoked',...next},tenant,data.reason)
    return {}
  }
  if (data) throw new Error('This action is unavailable in the static preview.')
  const capabilities = { invite:false, sessions:false, actions:[] }
  if (route === 'roles') {
    const tenant = filters.get('tenant')
    return { actorId: 'preview-admin', title: organizations.find(row => row.id === tenant)?.name ?? 'Platform', capabilities: {create:true,edit:true,delete:true},
      catalog: permissionGroups.map(group => ({name:group.name, items:group.codes.map(code => [code, permissionLabel(code, group.name)])})),
      roles: [...standardRoles.filter(role => role.scope === (tenant ? 'tenant' : 'platform')).map(role => ({
        ...role, standard:true, status:'Active', createdAt:role.created, updatedAt:role.created,
        assignments: users.filter(user => user.role === role.name && (user.tenantId ?? null) === tenant).map(user => ({
          userId:user.id, userName:user.name, email:user.email, organization:user.organizationName ?? 'Platform', status:user.status, mfa:user.mfa,
        })),
      })), ...customRoles.filter(role=>role.tenantId===tenant).map(role=>({...role,recentChanges:readDemoChanges().filter(row=>row.category==='Role' && row.resourceId===role.id).slice(0,5),assignments:users.filter(user=>user.tenantId===tenant&&user.role===role.name).map(user=>({userId:user.id,userName:user.name,email:user.email,organization:user.organizationName,status:user.status,mfa:user.mfa}))}))],
    }
  }
  if (route.startsWith('users/')) {
    const user = users.find(row=>row.id===decodeURIComponent(route.slice(6)) && (row.tenantId ?? '')===(filters.get('tenant') ?? ''))
    if (!user) throw new Error('Demo user unavailable.')
    const role = [...standardRoles.filter(row=>row.scope===(user.tenantId?'tenant':'platform')), ...customRoles.filter(row=>row.tenantId===(user.tenantId ?? null))].find(row=>row.name===user.role)
    const tenant = organizations.find(row => row.id === user.tenantId)
    const commercial = user.tenantId ? tenantCommercial(readCommercial(),user.tenantId) : null
    const plan = commercial?.plan
    const hasIntegration = plan?.features?.some(feature => ['API access','ERP integration','SFTP'].includes(feature))
    const effective = permissionGroups.map(group => ({ name:group.name, items:group.codes.map(code => {
      const included = Boolean(role?.permissions.includes(code))
      const reason = !included ? 'Role does not grant this permission' : user.mfa !== 'On' ? 'MFA off' : ['Suspended','Archived','Disconnected'].includes(tenant?.status) ? 'Tenant suspended' : user.tenantId && !tenant ? 'Tenant record unavailable' : user.status !== 'Active' ? 'Account inactive' : user.tenantId && (!plan || !commercial?.subscription) ? 'Not in plan' : commercial?.subscription?.status==='Cancelled' && !['invoices:view','invoices:view-received'].includes(code) ? 'Subscription cancelled' : commercial?.subscription?.status==='Suspended' && ['invoices:create','invoices:send','invoices:approve'].includes(code) ? 'Sending suspended' : user.tenantId && code.startsWith('integrations:') && !hasIntegration ? 'Not in plan' : null
      return { code, label:permissionLabel(code,group.name), granted:!reason, assigned:included, reason }
    }) }))
    return { user, actorId: 'preview-admin', activity: readDemoChanges().filter(event => event.resourceId === user.id).slice(0,10), roles: assignableRoles, capabilities: {...capabilities,assign:true,invite:user.canManageInvitation,actions:['suspend','deactivate','reactivate']}, rolePermissionCount:role?.permissions.length, loginHistory:[], assignments:role ? [{role:role.name, roleId:role.id}] : [], effective, acrossTenants:user.tenantId ? [{ id:user.id, tenantId:user.tenantId, tenant:user.organizationName, roles:[user.role] }] : [] }
  }
  const scope = filters.get('tenant')
  if (route!=='directory' && route!=='users') throw new Error('This action is unavailable in the static preview.')
  const invitations = filters.get('view')==='invitations'
  const search = (filters.get('q') ?? '').trim().toLowerCase()
  const matches = users.filter(row=>(row.tenantId ?? null) === scope && (invitations ? Boolean(row.invitationStatus) : Boolean(scope) || row.status !== 'Invited') &&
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
    rows:matches.slice((page-1)*10,page*10),total:matches.length,pages,page,capabilities:{...capabilities,invite:tenant ? Boolean(canInvite) : true},organizations,roles:route==='users' ? assignableRoles.map(role=>({id:role.id,name:role.name})) : [...new Set(users.map(row=>row.role))],
    summary:{ total:users.length, active:users.filter(row=>row.status==='Active').length,pending:users.filter(row=>row.status==='Invited').length,suspended:users.filter(row=>row.status==='Suspended').length },
  }
}
