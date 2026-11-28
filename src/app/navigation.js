import { Activity, Building2, Cable, CircleAlert, ClipboardList, Database, FileDown, FileText, FileUp, Gauge, Headphones, Landmark, Layers3, LayoutDashboard, Network, Search, Send, Settings, ShieldCheck, ShieldKeyhole, Users, Wallet } from 'lucide-react'

export const navigation = [
  { label: 'Workspace', items: [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, path: '/dashboard' },
    { id: 'tenants', label: 'Tenant Management', icon: Building2, path: '/super-admin/tenants', permission: 'tenants:view' },
    { id: 'groups', label: 'Groups', icon: Layers3, path: '/super-admin/groups', permission: 'tenants:view' },
    { id: 'onboarding', label: 'Onboarding', icon: ClipboardList, permission: 'tenants:view' },
    { id: 'users', label: 'User Management', icon: Users, permission: 'users:view', hidden: true },
    { id: 'roles', label: 'Roles & permissions', icon: ShieldKeyhole, permission: 'roles:view' },
    { id: 'master-data', label: 'Master Data', icon: Database, hidden: true },
  ] },
  { label: 'Invoice Monitoring', items: [
    { id: 'ar-invoices', label: 'AR Invoices', icon: FileUp, path: '/operations/invoices', direction: 'AR', permission: 'invoices:view-sent' },
    { id: 'ap-invoices', label: 'AP Invoices', icon: FileDown, path: '/operations/invoices', direction: 'AP', permission: 'invoices:view-received' },
  ] },
  { label: 'E-invoicing', items: [
    { id: 'fta-reporting', label: 'FTA Reporting', icon: Landmark, permission: 'fta:view', planned: 'Monitor tax-data submissions and reporting outcomes.' },
    { id: 'integrations', label: 'Integrations', icon: Cable, permission: 'integrations:manage', planned: 'Manage ERP, API, webhook and SFTP connections.' },
  ] },
  { label: 'Tax & Peppol Management', items: [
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
    { id: 'billing-plans', label: 'Plans Catalogue', icon: Layers3, permission: 'billing:view' },
    { id: 'billing-subscriptions', label: 'Tenant Subscriptions', icon: ClipboardList, permission: 'billing:view' },
    { id: 'billing-accounts', label: 'Billing Accounts', icon: Building2, permission: 'billing:view', hidden: true },
    { id: 'billing-usage', label: 'Usage & Invoice Volume', icon: Gauge, permission: 'billing:view' },
    { id: 'billing-invoices', label: 'Billing Invoices & Receipts', icon: FileText, permission: 'billing:view', hidden: true },
    { id: 'billing-payments', label: 'Payment History', icon: Wallet, permission: 'billing:view', hidden: true },
  ] },
  { label: 'Operations', items: [
    { id: 'monitoring', label: 'Monitoring', icon: Activity, permission: 'platform:configure', planned: 'Review service health, incidents and alerts.' },
    { id: 'support-tickets', label: 'Support & Tickets', icon: Headphones, permission: 'support:view', planned: 'Review support requests and ticket history.' },
    { id: 'audit-logs', label: 'Audit Logs', icon: ClipboardList, permission: 'audit:view', planned: 'Review platform activity and recorded changes.' },
    { id: 'settings', label: 'Settings', icon: Settings, planned: 'Review platform policies and preferences.' },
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
export const canOpen = (item, account) => !account || !item.permission || Boolean(account.permissions?.includes(item.permission))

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
