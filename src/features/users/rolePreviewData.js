export const permissionGroups = [
  ['Dashboard', 'dashboard', ['view']],
  ['Tenant Management', 'tenants', ['view', 'create', 'edit', 'change-status']],
  ['Invoices', 'invoices', ['view', 'create', 'edit', 'send', 'approve', 'view-received', 'cancel', 'export']],
  ['Users', 'users', ['view', 'create', 'edit', 'manage', 'invite', 'suspend']],
  ['Customers', 'customers', ['view', 'create', 'edit']],
  ['Suppliers', 'suppliers', ['view', 'create', 'edit']],
  ['VAT & Tax', 'tax', ['view', 'prepare', 'approve']],
  ['Peppol & SMP', 'peppol', ['view', 'monitor', 'manage-registration']],
  ['Integrations', 'integrations', ['view', 'manage', 'configure']],
  ['Reports', 'reports', ['view', 'export']],
  ['Billing & Subscription', 'billing', ['view', 'manage']],
  ['Settings', 'settings', ['view', 'edit']],
  ['Audit Logs', 'audit', ['view', 'export']],
].map(([name, module, actions]) => ({ name, codes: actions.map((action) => module + ':' + action) }))

export const allPermissions = permissionGroups.flatMap(({ codes }) => codes)

const standard = [
  ['super-admin', 'platform', 'Super Admin', 'Administers platform settings, access and operations.', allPermissions],
  ['operations', 'platform', 'Operations', 'Monitors tenants, invoice delivery and the network.', ['dashboard:view', 'tenants:view', 'invoices:view', 'peppol:monitor']],
  ['support', 'platform', 'Support', 'Reviews tenant and customer information for support.', ['dashboard:view', 'tenants:view', 'customers:view']],
  ['billing', 'platform', 'Billing', 'Manages subscriptions and billing reports.', ['dashboard:view', 'billing:view', 'billing:manage', 'reports:view']],
  ['auditor', 'platform', 'Read-only Auditor', 'Reviews records and exports audit reports.', ['dashboard:view', 'audit:view', 'audit:export', 'reports:view']],
  ['tenant-admin', 'tenant', 'Tenant Admin', 'Manages users and operations in an assigned tenant.', allPermissions.filter((code) => !code.startsWith('tenants:'))],
  ['invoice-creator', 'tenant', 'Invoice Creator', 'Creates and updates outgoing invoices.', ['invoices:view', 'invoices:create', 'invoices:edit']],
  ['invoice-approver', 'tenant', 'Invoice Approver', 'Reviews, approves and sends outgoing invoices.', ['invoices:view', 'invoices:approve', 'invoices:send']],
  ['accounts-payable', 'tenant', 'Accounts Payable', 'Reviews received invoices and supplier records.', ['invoices:view-received', 'suppliers:view']],
  ['viewer', 'tenant', 'Viewer', 'Reads invoices and reports for the assigned unit.', ['invoices:view', 'invoices:view-received', 'reports:view']],
]

export const standardRoles = standard.map(([id, scope, name, description, permissions]) => ({
  id, scope, name, description, permissions, system: true, created: '2026-10-01', updated: '2026-11-01',
}))

export const previewUsers = [
  { id: 'ahmed', scope: 'tenant', name: 'Ahmed Khan', email: 'ahmed@example.test', organization: 'ABC Holdings' },
  { id: 'mariam', scope: 'tenant', name: 'Mariam Ali', email: 'mariam@example.test', organization: 'ABC Holdings' },
  { id: 'layla', scope: 'platform', name: 'Layla Hassan', email: 'layla@example.test', organization: 'ASP Platform' },
]
export const previewUnits = ['ABC Trading LLC', 'ABC Technologies LLC', 'ABC Manufacturing LLC']
export const initialAssignments = [
  { id: 'a1', userId: 'ahmed', roleId: 'invoice-creator', unit: previewUnits[0], status: 'Active' },
  { id: 'a2', userId: 'ahmed', roleId: 'invoice-approver', unit: previewUnits[1], status: 'Active' },
  { id: 'a3', userId: 'ahmed', roleId: 'viewer', unit: previewUnits[2], status: 'Active' },
  { id: 'a4', userId: 'layla', roleId: 'operations', unit: 'Platform-wide', status: 'Active' },
]
