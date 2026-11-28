# Project discovery

Reviewed 27 November 2026. The independent product specification named in the brief was absent from the workspace and attachment directory. Repository findings are based on the files in this checkout.

## Stack and structure

| Area | Observed |
|---|---|
| Build | JavaScript ESM, React/React DOM 19.3.1, Vite 8.3.8, React plugin 6.3.0 |
| Navigation | React Router DOM 7.18.6, BrowserRouter in src/app/App.jsx, sidebar metadata in src/app/navigation.js |
| UI | Lucide React 1.78.0, Inter Variable 5.3.0, handwritten CSS in src/styles |
| State | Local React state, URL parameters, request hooks, session storage, useSyncExternalStore for local tenants |
| Requested stack additions | Tailwind, TanStack Table, React Hook Form, Zod, Recharts and Zustand are absent |
| Assets | src/assets/logo.png and Lucide icons; Inter loaded locally through Fontsource |
| Validation | npm test uses Node's test runner. npm run build bundles the frontend. No automated browser suite is configured in package.json |
| Vite server | vite.config.js loads existing tenant and user middleware in development and preview |

- `src/components` provides AdminLayout, Brand, DataTable and ProfileDropdown. Existing forms use native controls. UserAdminControls supplies a reusable native dialog and tenant status uses a separate native dialog. Dashboard uses bespoke invoice charts, metric cards and panels.
- `src/pages` owns route entry points. `src/features` contains dashboard, tenants, users, invoices, master data and fixture operations. `server` contains existing local middleware, identity, roles, tenant and audit logic. `test/access.test.mjs` covers selected access controls.
- No project environment file was observed at the root. Server code reads ASP_SESSION_LIFETIME_MINUTES, ASP_SESSION_IDLE_MINUTES, ASP_MFA_ENCRYPTION_KEY, ASP_ENABLE_LOCAL_PREVIEW, ASP_INVITE_BASE_URL, ASP_INVITE_EMAIL_WEBHOOK and ASP_INVITE_EMAIL_TOKEN. These are server configuration inputs. Keep their values outside client bundles.

## Current coverage

| Area | Present | Limits |
|---|---|---|
| Dashboard and shell | Responsive layout, breadcrumb, profile, date filters, charts, alerts | Some panels use sample metrics. Preview visibility and production access have separate concerns |
| Identity | Local preview, managed sign-in, invite acceptance, MFA, confirmation, tenant workspace | Existing middleware stores records and sessions in memory. Production identity is unverified |
| Tenants and groups | Eleven-column directory, eight detail tabs, invite, group/member screens, seven-step business wizard | Managed /api/super-admin and /api/onboarding calls have no matching handler in the checked-in Vite middleware. Local preview uses browser-generated records. Document verification queue is absent |
| AR/AP | Search, filters, status split, evidence and retry interactions | Invoice management is a separate fixture preview from tenant invoice data. Generated artifacts are demonstrations |
| Users and roles | Directory, detail, invitations, user API, role preview, workspace RoleManagement | Platform role preview and API-backed workspace editor implement overlapping concepts with different sources |
| Master data | Seven categories, import/export, record controls, sample code-list versions | Frontend-only state, CSV and Excel XML Spreadsheet, no authoritative code-list source |
| FTA, quota, certificates, health and support | Fixture operation routes plus some tenant tabs | No dedicated operational workflows for several modules. Some routes remain intentionally hidden from the sidebar |
| Integrations, settings and central audit | Domain concepts and some permissions exist | Dedicated registry, configuration and consolidated audit screens are absent |

## Priorities

Keep working routes and current sidebar preferences. Extract common modal, table-state and status behavior only after comparing both implementations. Review stale tenant components, duplicated invoice presenters and divergent preview/store adapters before attaching live contracts. Confirm current access guarantees at the actual service boundary. Browser route checks are presentation guards. The README describes a local server and does not establish production readiness.
