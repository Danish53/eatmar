import { lazy } from 'react'
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { canOpen, currentNavigation, navigationItems, routePath } from './navigation.js'
import UserManagementPage from '../pages/UserManagementPage.jsx'
import { readCommercial } from '../features/billing/commercialPreview.js'
import { isTenantPreview } from '../features/tenants/tenantFlowData.js'
import { billingModules, billingUrl, legacyBilling } from '../features/billing/commercialModel.js'
import { peppolModules } from '../features/peppol/operationsModel.js'
import SupportTicketsPage from '../pages/SupportTicketsPage.jsx'
import MonitoringPage from '../pages/MonitoringPage.jsx'
import FoundationPage from '../pages/FoundationPage.jsx'

const OnboardingManagementPage = lazy(() => import('../pages/OnboardingManagementPage.jsx'))
const PeppolOperationsPage = lazy(() => import('../pages/PeppolOperationsPage.jsx'))
const TaxPeppolPage = lazy(() => import('../pages/TaxPeppolPage.jsx'))
const BillingCommercialPage = lazy(() => import('../pages/BillingCommercialPage.jsx'))
const DashboardPage = lazy(() => import('../pages/DashboardPage.jsx'))
const TenantGroupsPage = lazy(() => import('../pages/TenantGroupsPage.jsx'))
const TenantsPage = lazy(() => import('../pages/TenantsPage.jsx'))
const TenantEditor = lazy(() => import('../features/tenants/TenantEditor.jsx'))
const TenantDetailPage = lazy(() => import('../pages/TenantDetailPage.jsx'))
const InvoiceManagementPage = lazy(() => import('../pages/InvoiceManagementPage.jsx'))
const MasterDataPage = lazy(() => import('../pages/MasterDataPage.jsx'))
const FtaReportingPage = lazy(() => import('../pages/FtaReportingPage.jsx'))
const IntegrationsPage = lazy(() => import('../pages/IntegrationsPage.jsx'))
const SettingsPage = lazy(() => import('../pages/SettingsPage.jsx'))
const AuditLogsPage = lazy(() => import('../pages/AuditLogsPage.jsx'))
const RolesPage = lazy(() => import('../pages/RolesPage.jsx'))
const UserDetailPage = lazy(() => import('../pages/UserDetailPage.jsx'))
const OperationsPage = lazy(() => import('../pages/OperationsPage.jsx'))

function LegacyTenants({ detail = false, organization = false }) {
  const { tenantId } = useParams()
  const { search, state } = useLocation()
  return <Navigate to={'/super-admin/tenants' + (detail ? '/' + encodeURIComponent(tenantId) : '') + (organization ? '?tab=organization' : search)} state={state} replace />
}

const phase4Routes = ['tax-profiles', 'tax-groups', 'participants', 'go-live'].flatMap((module) => [
  ['/operations/' + module, <TaxPeppolPage key={module} module={module} />],
  ['/operations/' + module + '/:entityId', <TaxPeppolPage key={module} module={module} />],
])

const peppolRoutes = peppolModules.flatMap(([module]) => {
  const base = '/operations/' + module
  const element = <PeppolOperationsPage key={module} module={module} />
  return module==='peppol-operations' ? [[base,element]] : [[base,element],[base+'/:recordId',element]]
})

function LegacyBilling({ module }) {
  const { recordId } = useParams()
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  let id = recordId
  if (module === 'billing-accounts') {
    const subscriptions = recordId && isTenantPreview() ? readCommercial().subscriptions.filter(row => row.accountId === recordId) : []
    id = (subscriptions.find(row => row.status !== 'Cancelled') ?? subscriptions[0])?.id
    if (id) params.set('tab', 'Billing Account')
  }
  return <Navigate to={billingUrl(module, id, params)} replace />
}

const billingRoutes = billingModules.flatMap(([module]) => {
  const path = '/operations/' + module
  const element = <BillingCommercialPage key={module} module={module} />
  return module==='billing' ? [[path,element]] : [[path,element],[path+'/:recordId',element]]
})
export const workspaceRoutes = [
  ...billingRoutes,
  ...Object.keys(legacyBilling).flatMap(module => {
    const path = '/operations/' + module
    const element = <LegacyBilling module={module} />
    return [[path, element], [path + '/:recordId', element]]
  }),
  ...peppolRoutes,
  ...phase4Routes,
  ['/operations/peppol-smp', <Navigate to="/operations/participants" replace />],
  ["/operations/onboarding", <OnboardingManagementPage />],
  ["/operations/onboarding/:applicationId", <OnboardingManagementPage />],
  ["/operations/invoices", <InvoiceManagementPage />],
  ["/operations/invoices/:invoiceRecordId", <InvoiceManagementPage />],
  ["/operations/master-data", <MasterDataPage />],
  ["/operations/fta-reporting", <FtaReportingPage />],
  ["/operations/integrations", <IntegrationsPage />],
  ["/operations/integrations/:connectorId", <IntegrationsPage />],
  ["/operations/monitoring", <MonitoringPage />],
  ["/operations/support-tickets", <SupportTicketsPage />],
  ["/operations/settings", <SettingsPage />],
  ["/operations/audit-logs", <AuditLogsPage />],
  ["/operations/roles", <RolesPage />],
  ["/operations/users", <UserManagementPage />],
  ["/operations/users/:userId", <UserDetailPage />],
  ["/dashboard", <DashboardPage />],
  ["/super-admin/groups", <TenantGroupsPage />],
  ["/super-admin/tenants", <TenantsPage />],
  ["/super-admin/tenants/:tenantId/edit", <TenantEditor />],
  ["/super-admin/tenants/:tenantId", <TenantDetailPage />],
  ["/operations/tenants", <LegacyTenants />],
  ["/operations/tenants/new", <LegacyTenants />],
  ["/operations/tenants/:tenantId/onboarding", <LegacyTenants detail />],
  ["/operations/tenants/:tenantId/group", <LegacyTenants detail organization />],
  ["/operations/tenants/:tenantId", <LegacyTenants detail />],
  ["/operations/:sectionId", <OperationsPage />],
  ...navigationItems.filter((item) => item.planned).map((item) => [routePath(item), <FoundationPage item={item} />]),
]

export function WorkspaceAccess({ account }) {
  const { pathname, search } = useLocation()
  const item = currentNavigation(pathname, search)
  if (['audit-logs', 'settings', 'fta-reporting'].includes(item?.id)) return <Outlet />
  return item && !canOpen(item, account) ? <FoundationPage denied account={account} /> : <Outlet />
}
