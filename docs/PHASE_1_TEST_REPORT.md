# Phase 1 test report

## Results

| Check | Result |
| --- | --- |
| `npm.cmd run dev -- --host 127.0.0.1 --port 5194` | Vite started and served the login page |
| `npm.cmd test` | Six existing tests passed |
| `npm.cmd run build` | Vite production build succeeded and emitted separate module chunks |
| Headless Edge with the local Vite frontend | All 17 sidebar destinations rendered, including both invoice directions |
| Dashboard responsive behavior | No document-level horizontal overflow at 320, 390, 820, 1024 or 1440 CSS pixels |
| Dashboard data | Eight KPI cards, six recent sample invoices and an incomplete FTA label rendered |
| Workspace shell | Desktop collapse, mobile drawer and route closing, AP active state, search/no matches, notification popover and profile settings verified |
| Access and sign-in | Preview login, logout, 404 and access-denied states verified |
| Recovery | Invalid email, mismatched passwords and both confirmation states verified |
| Error handling | A blocked dashboard module produced the recoverable error and retry restored the dashboard |

The normal browser flow recorded no uncaught JavaScript exceptions. The deliberate module-request failure produced the expected diagnostic. Error and empty states were exercised. The loading fallback is implemented through Suspense and was not independently tested under an artificial delay. Existing tenant and account operations were not exhaustively retested. Real password recovery and live monitoring remain service dependencies.
