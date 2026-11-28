# Tenant UI refinement

The Super Admin tenant directory has a compact title, six summary cards, three tenant tabs and primary filters for tenant type, status and country. Existing date, emirate, plan, onboarding and sort controls are behind More filters and sorting. The table keeps pagination and the preview row menu offers View Details, Edit and Change Status. The listing description and visible development paragraph were removed. A source search found no duplicate-filter UI. Duplicate validation remains in the form.

Add Tenant, Edit and Add Subsidiary share one dialog with tenant, registration, contact and tax sections. The form uses six columns on wide screens and fewer columns on narrower screens. The subsidiary picker searches eligible parents. Editing retains the existing hierarchy and established tax identity. Cancel discards the draft and successful submissions close the dialog with browser-local confirmation.

Send Invite uses a separate form. It captures contact, company, email, tenant type, applicable parent and optional message in the existing preview tenant store. The directory displays the Invited status. Resend is available on eligible tenant details.

Tenant details show eight primary tabs. Existing secondary sections remain accessible via their direct links. Documents provide a metadata viewer. Branch actions remain scoped to the selected entity. The status dialog can open from the directory or detail header, requires a target and reason, and shows a suspension warning only when relevant. It retains existing lifecycle transitions.

## Files

- src/pages/TenantsPage.jsx and TenantDetailPage.jsx
- src/features/tenants/PreviewTenantDirectory.jsx and PreviewTenantPanels.jsx
- src/features/tenants/TenantEditor.jsx, TenantInviteDialog.jsx and TenantParentFields.jsx
- src/features/tenants/localTenantState.js
- src/styles/tenantDirectory.css

## Verification

Headless Edge checked tabs, search, filter disclosure, Add Tenant cancellation, duplicate validation, parent and subsidiary creation, summary counts, invite recording, edit, all eight detail tabs, document metadata viewing, branch creation/editing, and status change from the list with activity and detail modal verification. The editor had no horizontal overflow at 390, 820 and 1440 pixels. The completed browser run recorded no uncaught JavaScript exceptions. The six existing tests and production build passed.

New writes and invite recording use browser-local preview state. Managed request contracts are preserved and managed write flows were not exercised. File storage, email delivery, FTA verification and Peppol communication remain service dependencies.
