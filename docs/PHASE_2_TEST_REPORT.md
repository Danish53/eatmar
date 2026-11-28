# Phase 2 test report

| Scenario | Result |
| --- | --- |
| Directory | All Tenants, Parent Companies and Subsidiaries, pagination, sort by company name, search, no results, status and UAE filters, and clear filters passed in Edge |
| Create and edit | Create cancel, required fields, duplicate name, review, create parent, create subsidiary with a preselected parent, and edit trading name passed |
| Hierarchy | Empty parent, linked subsidiary and navigation back to its parent passed |
| Tenant detail | Overview, Company Information, Legal & Tax, Company Structure, Branches, Peppol, Documents and Activity routes opened |
| Branches | Add, view, edit and change operational status passed |
| Tenant status | List action, required reason, cancel, confirm, updated directory and matching details activity passed |
| Responsive | Directory and details showed no page-level horizontal overflow at 1440, 820 and 390 px |
| Browser runtime | Successful run recorded no uncaught JavaScript exceptions |
| Model assertions | Invalid/suspended parent, self-exclusion, distinct subsidiary tax data, duplicate TRN and registration number, and allowed transition list passed |
| Existing tests | `npm.cmd test` passed all 6 |
| Production build | `npm.cmd run build` succeeded with 2,204 modules transformed |

The first build failed because the pasted Phase 2 brief was embedded in `invoicePreview.js`. The inserted text was removed and the original invoice logic compiled. Browser checks were run against local Vite. Test scripts waited for React Router transitions before changing the next field or asserting UI state.

Date-range edge cases, managed tenant writes, and assistive-technology behavior were not independently exercised. External tax verification, delegated permissions and document storage depend on future integrations.
