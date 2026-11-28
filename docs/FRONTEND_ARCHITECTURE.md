# Frontend architecture

## Keep the current application shape

`src/app` assembles routes and capability-aware navigation. `src/pages` hosts route entry points and page-level wiring. `src/features/<area>` owns domain components, selectors and data adapters. `src/components` hosts design-system components once genuinely shared. `src/styles` owns tokens and feature styling. Keep JavaScript, React Router and current Vite configuration. Keep backend work outside this plan.

| Route area | Existing strategy |
|---|---|
| /login, /account/sign-in, /accept-invitation/:token | Preserve preview and managed account entry points. Never expose passwords or invitation tokens in operational views |
| /dashboard | Preserve Platform Overview and distinguish live data from fixtures |
| /super-admin/tenants, /super-admin/tenants/:tenantId | Canonical tenant routes. Keep old operation routes as compatibility redirects. Tenant IDs are opaque identifiers |
| /super-admin/groups?group=ID | Preserve group selection and tab query state |
| /onboarding/:tenantId | Tenant-scoped business journey, separate from Super Admin authorization |
| /operations/invoices, /operations/master-data, /operations/users/:userId, /operations/users, /operations/roles | Reuse explicit routes |
| /operations/:sectionId | Retain compatibility for sample operations until a dedicated replacement is accepted |
| /workspace/:tenantId and /workspace/:tenantId/roles | Keep tenant workspace separation |

Future route names in the roadmap are proposed frontend URLs. They do not imply that a service endpoint exists.

## Data and permissions

- Keep search, filters, direction, pagination and view-specific tabs in URL parameters where shareable. Reset page when filters change. Keep pending modal edits local. Store cross-route state only when required. Introduce Zustand only for demonstrably shared workflows that cannot be handled by URL/context or current stores.
- Keep live request logic separate from preview state. Normalize records at a feature boundary, isolate preview fixtures, abort stale requests and key cached views by tenant and environment. Avoid stale results and cross-context retained detail data.
- Capability-driven links and button states improve UX. Backend remains authoritative for tenant scopes, delegated grants, MFA escalation, mutations and resource reads. Confirm actual response data before asserting success. Handle unauthenticated, forbidden, unavailable, validation and conflict responses separately.
- Required future contract shapes, subject to service-owner agreement: list returns rows, total and page metadata; detail returns the resource and scoped capabilities; mutations return a confirmed result or stable code, message and optional field errors; asynchronous actions expose request/correlation ID, readable lifecycle and outcome. Identity contract identifies role, scope and expiry. Transport/reporting contracts return distinct statuses, timestamps and safe references. Integration settings return masked credential metadata. Audit streams expose actor/time, scope, action, reason and before/after. Never invent external URLs or payloads.

## Components and adoption

Reuse AdminLayout, ProfileDropdown, DataTable, UserDialog, existing status pills, chart wrappers and CSS tokens. Wrap shared table conventions for loading, error, empty, active filters, labels and responsive scrolling. Preserve native form validation and controlled fields initially. Evaluate React Hook Form and Zod for complex wizard validation when Phase 3 has a pinned contract. Evaluate TanStack Table only for a demonstrated gap in the existing table. Evaluate Recharts only for dashboard requirements the current charts cannot satisfy. Evaluate incremental Tailwind adoption separately with a migration decision, rather than adding a second styling system during Phase 1.

Use native modal focus management, inline field errors, actionable retry, aria-live feedback, URL-driven details and server-confirmed status updates. Keep destructive actions reasoned and keyboard accessible. Use regression fixtures for loading, empty, populated, failures and denied states. Pair frontend checks with server contract and access tests when available.
