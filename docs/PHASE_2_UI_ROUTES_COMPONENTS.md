# Phase 2 routes and components

| Route | Responsibility |
| --- | --- |
| `/super-admin/tenants` | Directory entry, browser preview and existing managed listing |
| `/super-admin/tenants/create` | Create parent or subsidiary. The optional parent query preselects a company |
| `/super-admin/tenants/:tenantId` | Tenant detail with query-driven sections and back navigation |
| `/super-admin/tenants/:tenantId/edit` | Edit preview tenant while preserving tenant type and parent relationship |
| `/super-admin/groups` | Existing groups workflow |
| `/onboarding/:tenantId` | Existing canonical-record onboarding entry |

`PreviewTenantDirectory` owns the local directory, filter state and row menu. `TenantEditor` handles step navigation, fields and review. `PreviewTenantPanels` renders company, tax, hierarchy, branches, Peppol, documents and activity. `tenantDirectoryModel.js` holds validation and view classifications. `tenantPreviewData.js` holds development fixtures. `localTenantState.js` persists browser-session changes.

The module reuses the Phase 1 PageHeader, PageState, DataTable, existing native dialog, and shared inputs and CSS tokens.
