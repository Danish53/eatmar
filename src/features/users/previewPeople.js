export const previewPeople = [
  { id:'preview-admin', userId:'DEMO-001', name:'Preview Super Admin', email:'superadmin@example.test', userType:'Platform Super Admin', mfa:'On', role:'Super Admin', status:'Active', emailVerified:true },
  { id:'preview-operations', userId:'DEMO-002', name:'Preview Operations', email:'operations@example.test', userType:'Platform Staff', mfa:'Off', role:'Operations', status:'Invited', invitedBy:'Preview Super Admin', createdAt:'2026-12-01T08:00:00+04:00', inviteExpires:Date.parse('2026-12-01T10:00:00+04:00') },
  { id:'preview-tenant-admin', userId:'DEMO-003', name:'Preview Tenant Admin', email:'tenant-admin@example.test', userType:'Tenant Admin', mfa:'On', role:'Tenant Admin', status:'Active', tenantId:'sample-tenant-01', emailVerified:true },
]
const extraUsersKey = 'asp-demo-additional-users'
export function demoUsers() {
  try { return [...previewPeople,...JSON.parse(sessionStorage.getItem(extraUsersKey) ?? '[]')] } catch { return previewPeople }
}
export const previewSeats = tenantId => demoUsers().filter(user => user.tenantId === tenantId && user.status !== 'Deactivated').length
export function saveDemoUser(user) {
  sessionStorage.setItem(extraUsersKey,JSON.stringify([...demoUsers().slice(previewPeople.length),user]))
}
