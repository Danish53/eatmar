# Requirements traceability

Status refers to this checkout. “Preview” means a browser fixture or local middleware demonstration. Production service acceptance requires separate evidence.

| Requirement | Relevant module | Phase | Status | Dependency or verification |
|---|---|---|---|---|
| Dashboard | DashboardPage and dashboard features | 1 | Mixed | Validate sources, date range and sample metric labeling |
| Authentication and MFA | LoginPage, ManagedAccountPage, ConfirmIdentityDialog | 1, 8 | Local middleware | Confirm production identity, MFA and sessions |
| Roles and permissions | RolesPage and RoleManagement | 8 | Preview and local middleware | Unify role catalog contract and scope rules |
| Platform users | UserDirectory and UserDetailPage | 8 | Local middleware | Confirm invite delivery and protected status changes |
| Tenant management | TenantsPage and TenantDetailPage | 2 | Preview / managed contract missing | Verify directory, pagination, grants, status audit |
| Parent companies | TenantGroupsPage | 2 | Preview | Validate ownership versus billing owner |
| Subsidiaries | TenantGroupsPage and onboarding | 2, 3 | Preview | Check separate legal entity, TIN and explicit access |
| Branch management | TenantDetailPage and onboarding | 2, 3 | Preview | Confirm owning legal entity and identifier rules |
| Tenant onboarding | TenantOnboardingPage | 3 | Preview / managed contract missing | EmaraTax registry, duplicate checks and approval |
| Document verification | Proposed verification module | 3 | Gap | Evidence upload, reviewer assignment, lifecycle |
| Legal entity management | Tenant profile and group flow | 2, 3 | Partial | Pin business/verification records and permission boundaries |
| TRN and TIN | Tenant profile and tax step | 4 | Preview validation | Official formats, duplicates, exceptions and lock policy |
| VAT Tax Group | Tax step and Tax & Peppol tab | 4 | Preview fields | Representative relationship and authoritative validation |
| Peppol participant | Tenant identifiers and registration view | 4 | Preview | Scheme, provisioning and confirmations |
| SMP information | Tax & Peppol and registration helpers | 6 | Partial | Metadata, certificate and supported process events |
| AR invoices | InvoiceManagementPage, InvoiceEvidencePage and tenant invoice links | 5 | Implemented in frontend preview, managed history uses the existing tenant-scoped read | Cross-tenant feed, original documents, verified evidence and authorized retry contract |
| AP invoices | Same directory and evidence routes, with separate receipt, routing, validation and ERP fields | 5 | Implemented in frontend preview, managed history uses the existing tenant-scoped read | Inbound payload, routing decisions and delivery evidence contracts |
| FTA monitoring | Tenant reporting and fixture FTA route | 7 | Preview | Authoritative TDD, FTA outcomes, correlation and retry |
| ERP/API/SFTP | Proposed integration registry | 9 | Gap | Connector metadata and secret custody |
| Master Data | MasterDataPage | 10 | Preview | Reference identity, catalog lifecycle and file formats |
| Plans and billing | Tenant quota tab and fixture operations | 11 | Partial | Subscription/usage contract and effective policy |
| Support tickets | Fixture support route | 12 | Preview | Ticket workflow, scoped reads and RBAC |
| System monitoring | Fixture health/certificates and dashboard alerts | 6, 12 | Preview | Trusted service telemetry and alert ownership |
| Audit logs | Tenant/group audit and identity audit APIs | 8, 12 | Partial | Durable append-only storage, scope and retention |
| Platform settings | Proposed settings area | 13 | Gap | Test/live isolation, policy, audit and privileges |

Open cross-check: every row awaits comparison with the named DOCX. Regulatory and service-contract questions are tracked separately in [ASP requirements analysis](ASP_REQUIREMENTS_ANALYSIS.md).

## Phase 1 frontend implementation

| Brief requirement | Implementation |
| --- | --- |
| Responsive shell and top navigation | `src/components/AdminLayout.jsx`, `src/components/ProfileDropdown.jsx`, `src/styles/foundation.css` |
| Centralized routes, guards, missing/denied states and later modules | `src/app/navigation.js`, `src/app/workspaceRoutes.jsx`, `src/app/App.jsx`, `src/pages/FoundationPage.jsx` |
| Login and recovery UI | `src/pages/LoginPage.jsx`, `src/pages/PasswordRecoveryPage.jsx` |
| Dashboard KPIs, AR/AP, separate FTA status, hierarchy and health | `src/pages/DashboardPage.jsx`, `src/features/dashboard/foundationPreview.js`, `src/features/invoices/invoicePreview.js` |
| Reusable controls, states and system tokens | `src/components/FoundationUI.jsx`, `src/components/DataTable.jsx`, `src/styles/global.css`, `src/styles/foundation.css` |
| Verification and limitations | `PHASE_1_TEST_REPORT.md`, `PHASE_1_IMPLEMENTATION_REPORT.md`, `PHASE_1_COMPLETION_CHECKLIST.md` |

## Phase 2 tenant management

| Requirement | Implementation |
| --- | --- |
| Tenant directory and filters | src/pages/TenantsPage.jsx and src/features/tenants/PreviewTenantDirectory.jsx |
| Parent and subsidiary creation, edit and validation | src/features/tenants/TenantEditor.jsx and tenantDirectoryModel.js |
| Tenant details, hierarchy, branches, tax and documents | src/pages/TenantDetailPage.jsx and src/features/tenants/PreviewTenantPanels.jsx |
| Local state, activity and status updates | src/features/tenants/localTenantState.js and PreviewTenantDirectory.jsx |
| Routes and scoped preview | src/app/workspaceRoutes.jsx and src/features/tenants/tenantFlowData.js |
| Future service and regulatory dependencies | PHASE_2_DATA_MODEL.md and PHASE_2_COMPLETION_CHECKLIST.md |

## Phase 3 onboarding preview

| Requirement | Implementation |
| --- | --- |
| Shared application and invitation workflow | src/features/tenants/localTenantState.js and TenantInviteDialog.jsx |
| Customer registration, drafts and application tracking | src/pages/CustomerOnboardingPage.jsx and src/features/tenants/OnboardingApplicationFields.jsx |
| Review, corrections, documents, approval and activation | src/pages/OnboardingManagementPage.jsx and src/features/tenants/onboardingApplicationModel.js |
| Dependencies and validation | PHASE_3_ONBOARDING_DATA_MODEL.md and PHASE_3_TEST_REPORT.md |

## Phase 4 entity readiness

| Requirement | Implementation |
| --- | --- |
| Tax profiles, Tax Groups, participant and go-live routes | src/pages/TaxPeppolPage.jsx and src/app/workspaceRoutes.jsx |
| Controlled evidence and decision forms | src/features/tenants/ReadinessActionDialog.jsx |
| Separate environments, entity gates and browser-local history | src/features/tenants/readinessModel.js and localTenantState.js |

Phase 4 records manual evidence in the development preview. Authorized production connections, durable access controls and audit storage remain integration requirements.
