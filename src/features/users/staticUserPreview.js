import { readLocalTenantState } from '../tenants/localTenantState.js'

const people = [
  { id:'preview-admin', userId:'DEMO-001', name:'Preview Super Admin', email:'superadmin@example.test', userType:'Platform Super Admin', role:'Super Admin', status:'Active', emailVerified:true },
  { id:'preview-operations', userId:'DEMO-002', name:'Preview Operations', email:'operations@example.test', userType:'Platform Staff', role:'Operations', status:'Invited', invitationStatus:'Pending', invitedBy:'Preview Super Admin' },
  { id:'preview-tenant-admin', userId:'DEMO-003', name:'Preview Tenant Admin', email:'tenant-admin@example.test', userType:'Tenant Admin', role:'Tenant Admin', status:'Active', tenantId:'sample-tenant-01', emailVerified:true },
]

export function staticUserRequest(path) {
  const [route,query] = path.split('?')
  const filters = new URLSearchParams(query)
  const organizations = readLocalTenantState().filter(row=>row.legalEntityId).map(row=>({id:row.id,name:row.name,status:row.status,type:row.type}))
  const users = people.map(user=>({ ...user, organizationName:organizations.find(row=>row.id===user.tenantId)?.name }))
  const capabilities = { invite:false, sessions:false, actions:[] }
  if (route.startsWith('users/')) {
    const user = users.find(row=>row.id===decodeURIComponent(route.slice(6)) && (row.tenantId ?? '')===(filters.get('tenant') ?? ''))
    if (!user) throw new Error('Demo user unavailable.')
    return { user, capabilities, companyType:organizations.find(row=>row.id===user.tenantId)?.type }
  }
  if (route!=='directory') throw new Error('This action is unavailable in the static preview.')
  const invitations = filters.get('view')==='invitations'
  const search = (filters.get('q') ?? '').trim().toLowerCase()
  const matches = users.filter(row=>(!invitations || row.invitationStatus) &&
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
