# Phase 1 implementation

The existing Vite React application now has a compact Super Admin shell and dashboard. The shell retains the Atmar brand, Inter typography and #270746 theme. Phase 1 restores sidebar entries for Master Data, AR/AP invoices, FTA reporting and operations as specified in the new brief.

## Routes and UI

- The grouped sidebar collapses on desktop and opens as a dismissible drawer on mobile. The top bar provides breadcrumbs, page search, notifications, support and the account menu.
- `src/app/workspaceRoutes.jsx` maps routes to screens and checks existing account permissions at the UI level. It keeps existing route aliases and lazy-loads larger modules.
- `/forgot-password` and `/reset-password` validate input and demonstrate confirmation. They require a recovery service for email delivery or password changes. Preview sign-in retains the existing integration. Remember email stores only the email in the browser when selected.
- `/unauthorized` and unmatched workspace routes show friendly status screens. Workspace loading uses Suspense and page failures offer a retry.
- The dashboard includes eight KPIs, invoice processing breakdown, tenant hierarchy counts, recent invoices, recent platform activity and service health. Invoice delivery and FTA reporting have separate status columns. Delivered invoices awaiting FTA reporting are marked incomplete.
- Future screens use consistent placeholders. Existing tenants, tenant details, groups, user management, roles, invoice management and master data continue to use their established routes.

## Reuse and limitations

The implementation uses the existing logo, CSS variables, responsive breakpoints, DataTable, profile menu, native form controls and UserDialog. Search matches page names. Notifications show an empty state. Profile settings displays account information.

Dashboard examples appear in development. Production dashboard metrics, activity and integrations show unavailable or empty states until an approved data connection exists. Real monitoring, password recovery, profile editing and future business modules require later delivery. Existing security enforcement remains with the server. No packages, backend files or environment settings were changed.
