import { Activity, Building2, Cable, CircleAlert, ClipboardList, Database, FileDown, FileText, FileUp, Gauge, Headphones, Landmark, Layers3, LayoutDashboard, Network, Search, Send, Settings, ShieldCheck, ShieldKeyhole, Users, Wallet } from 'lucide-react'


export const navigation = [
  { label: 'Workspace', items: [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, path: '/dashboard' },
    { id: 'tenants', label: 'Tenant Management', icon: Building2, path: '/super-admin/tenants', permission: 'tenants:view' },
    { id: 'groups', label: 'Groups', icon: Layers3, path: '/super-admin/groups', permission: 'tenants:view' },
    { id: 'onboarding', label: 'Onboarding', icon: ClipboardList, permission: 'tenants:view', hidden: true },
    { id: 'master-data', label: 'Master Data', icon: Database, hidden: true },
  ] },
  { label: 'Invoice Monitoring', items: [
    { id: 'ar-invoices', label: 'AR Invoices', icon: FileUp, path: '/operations/invoices', direction: 'AR', permission: 'invoices:view-sent' },
    { id: 'ap-invoices', label: 'AP Invoices', icon: FileDown, path: '/operations/invoices', direction: 'AP', permission: 'invoices:view-received' },
  ] },
  { label: 'E-invoicing', items: [
    { id: 'fta-reporting', label: 'FTA Reporting', icon: Landmark, permission: 'fta:view' },
    { id: 'integrations', label: 'Integrations', icon: Cable, permission: 'integrations:manage', keywords: ['API', 'API Keys', 'Peppol', 'Webhook', 'ERP', 'SFTP'] },
  ] },
  { label: 'Tax & Peppol Management', hidden: true, items: [
    { id: 'tax-profiles', label: 'Tax Profiles', icon: Landmark, permission: 'tenants:view' },
    { id: 'tax-groups', label: 'Tax Groups', icon: Layers3, permission: 'tenants:view' },
    { id: 'go-live', label: 'Go-Live Readiness', icon: ShieldCheck, permission: 'tenants:view' },
  ] },
  { label: 'Peppol Operations', hidden: true, items: [
    { id: 'peppol-operations', label: 'Operations Overview', icon: Activity, permission: 'peppol:view' },
    { id: 'participants', label: 'Participant Directory', icon: Network, permission: 'peppol:view' },
    { id: 'smp-lookups', label: 'SMP Lookup Monitor', icon: Search, permission: 'smp:view' },
    { id: 'peppol-catalogue', label: 'Document & Process Catalogue', icon: ClipboardList, permission: 'smp:view' },
    { id: 'access-points', label: 'Access Point Monitoring', icon: Cable, permission: 'peppol:view' },
    { id: 'as4-messages', label: 'AS4 / MDN Message Monitor', icon: Send, permission: 'peppol:view' },
    { id: 'certificates', label: 'Certificate Inventory', icon: ShieldCheck, permission: 'peppol:view' },
    { id: 'routing-failures', label: 'Routing Failures & Retry Queue', icon: CircleAlert, permission: 'peppol:view' },
  ] },
  { label: 'Billing & Commercial', items: [
    { id: 'billing', label: 'Billing Overview', icon: Wallet, permission: 'billing:view' },
    { id: 'billing-plans', label: 'Plans & Subscriptions', icon: Layers3, permission: 'billing:view' },
    { id: 'billing-usage', label: 'Usage & Invoices', icon: Gauge, permission: 'billing:view' },
  ] },
  { label: 'Access & Control', items: [
    { id: 'roles', label: 'Roles & Permissions', icon: ShieldKeyhole, permission: 'roles:view' },
    { id: 'users', label: 'Users', icon: Users, permission: 'users:view' },
    { id: 'audit-logs', label: 'Audit Logs', icon: ClipboardList, permission: 'audit:view' },
    { id: 'settings', label: 'Settings', icon: Settings, permission: 'platform:configure' },
  ] },
  { label: 'Operations', items: [
    { id: 'monitoring', label: 'Monitoring', icon: Activity, permission: 'platform:configure' },
    { id: 'support-tickets', label: 'Support & Tickets', icon: Headphones, permission: 'support:view' },
  ] },
  { label: 'Legacy', hidden: true, items: [
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'fta', label: 'FTA reporting', icon: Landmark },
    { id: 'quota', label: 'Quota usage', icon: Gauge },
    { id: 'health', label: 'Service health', icon: Activity },
    { id: 'support', label: 'Support tickets', icon: Headphones },
  ] },
]

export const navigationItems = navigation.flatMap(({ items }) => items)
export const routePath = (item) => item.path ?? '/operations/' + item.id
export const navigationUrl = (item) => routePath(item) + (item.direction ? '?direction=' + item.direction : '')
const platformAreas = {
  Operations: ['ar-invoices', 'ap-invoices', 'fta-reporting', 'monitoring'],
  Support: ['support-tickets'],
  Billing: ['billing', 'billing-plans', 'billing-usage'],
}
export function canOpen(item, account) {
  if (!account) return true
  if (account.tenantId) return false
  if (item.id === 'groups' && ['Operations', 'Support', 'Billing'].includes(account.role)) return true
  if (item.permission === 'billing:view' && ['Operations', 'Support', 'Finance'].includes(account.role)) return true
  if (account.role === 'Super Admin' || ['Auditor', 'Read-only Auditor'].includes(account.role)) return true
  const modules = platformAreas[account.role]
  return modules ? modules.includes(item.id) : !item.permission || Boolean(account.permissions?.includes(item.permission))
}

export function sectionPath(id) {
  const item = navigationItems.find((entry) => entry.id === id)
  return item ? navigationUrl(item) : '/operations/' + id
}

export function currentNavigation(pathname, search) {
  if (pathname === '/operations/invoices' || pathname.startsWith('/operations/invoices/')) {
    const direction = new URLSearchParams(search).get('direction') === 'AP' ? 'AP' : 'AR'
    return navigationItems.find((item) => item.direction === direction)
  }
  return navigationItems.find((item) => !item.direction && (pathname === routePath(item) || pathname.startsWith(routePath(item) + '/')))
}
