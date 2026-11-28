# Phase 3 test report

| Check | Result |
| --- | --- |
| Self-registration and draft persistence | Headless Edge registered a parent company, saved and reopened a draft, selected required documents and submitted |
| Review and correction | Started review, requested a replacement, verified the customer received that reason and could replace only the requested file, and resubmitted |
| Approval and activation | Verified both required documents, approved, activated separately and read Active on the reviewer page |
| Invitation and subsidiary | Sent a browser-local subsidiary invitation with a selected parent, accepted it and submitted the subsidiary application |
| Rejection | Rejected a document with a reason, rejected the application and verified the customer could see the rejection reason |
| Responsive | Checked desktop, tablet and 390px mobile. Customer application and mobile admin directory fit the viewport |
| Runtime and persistence | Browser run recorded no uncaught JavaScript exceptions. The test password was absent from session storage |
| Existing tests | npm.cmd test passed 6 tests |
| Build | npm.cmd run build succeeded with 2,210 modules transformed |

The initial activation assertion exposed that operational tenant status only appeared in the Overview tab. It now appears in the review header and in approved customer tracking. The extended browser run passed.

Invitation expiry/revoke/resend, general section correction and authorization with a managed account were not separately exercised end to end. Real credentials, mail delivery, document content and regulatory validation require service integrations.
