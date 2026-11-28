# Phase 1 file structure

| Path | Responsibility |
| --- | --- |
| `src/app/App.jsx` | Public routing and existing session orchestration |
| `src/app/navigation.js` | Grouped module metadata, permission keys, links and active navigation |
| `src/app/workspaceRoutes.jsx` | Workspace route configuration, compatibility redirects, lazy imports and UI guard |
| `src/components/AdminLayout.jsx` | Responsive workspace shell, breadcrumb, search and notification entry points |
| `src/components/ProfileDropdown.jsx` | Profile settings and logout |
| `src/components/FoundationUI.jsx` | Page heading, page states, error boundary and password control |
| `src/components/DataTable.jsx` | Existing scrollable and keyboard-focusable table |
| `src/features/users/UserAdminControls.jsx` | Existing form dialog infrastructure reused by workspace search |
| `src/pages/LoginPage.jsx` | Existing preview sign-in, remember email and recovery entry point |
| `src/pages/PasswordRecoveryPage.jsx` | Local forgot/reset password form states |
| `src/pages/FoundationPage.jsx` | Planned modules, profile summary, 404 and access denied |
| `src/pages/DashboardPage.jsx` | Overview, KPIs, invoice and tenant summaries, activity and health |
| `src/features/dashboard/foundationPreview.js` | Sample tenant counts and platform activity |
| `src/features/invoices/invoicePreview.js` | Existing invoice fixtures and reporting classification |
| `src/styles/foundation.css` | Shell and foundation styling over existing global tokens |
| `src/styles/login.css`, `src/styles/dashboard.css` | Screen-level styling |

Primary and sidebar color use #270746. Text uses #28252c, muted text #625e68, canvas #f7f7fa and borders #e7e4ea. Informational text uses #255b8e. Status treatments use text and restrained green, amber and red fills. Inter is the UI font with 12–13 px supporting text, a 22 px dashboard heading and 24 px KPI values. Panel spacing uses 12 px and a compact 8 px radius. Existing focus outlines and global panel borders are reused. The drawer uses the existing overlay layers and native dialog/popover elements use the browser top layer. The shell switches to a drawer at 820 px and compacts top bar controls at 600 px.
