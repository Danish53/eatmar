# Super Admin E-Invoicing

A React and Vite frontend for the platform Super Admin workspace.

## Run locally

```sh
npm ci
npm run dev
npm run build
```

Open the URL printed by Vite and enter any valid-format email and a non-empty password to open the demo workspace.

## Static Vercel demo

Vercel uses `npm run build:static` and serves `dist`. The Vercel configuration forwards client routes to `index.html`. The branded sign-in screen opens a browser-local demo session through **Open demo dashboard**.

Run `npm run build:static` followed by `npm run preview:static` to test the same build locally. The static demo uses local fixtures and browser state. Account authentication, user invitations by email and live data require services. The regular Vite development command still uses the local demo middleware.

## Project structure

- `src/app/` contains React Router setup and navigation.
- `src/components/` contains the shared workspace layout and brand.
- `src/pages/` contains the login, dashboard and operation record views.
- `src/features/` contains dashboard panels and sample records.
- `src/styles/` contains shared and dashboard styles.

The demo session is stored in the current browser tab. All records are fixtures. Connect server-side authentication, MFA, authorization, and platform data before using this frontend for real operations. Configure the web host to serve `index.html` for client routes.


## Tenant workspace demo

The Vite dev and preview servers expose a local tenant API for search, filters, pagination, onboarding, and status changes. Records and audit entries are held in server memory and reset on restart. Email delivery, Peppol/SMP registration, and invoice enforcement need live service integrations and server-side access control. Use the localhost development server to exercise the demo API.



## User management demo

The existing localhost platform preview remains available. Managed users sign in at /account/sign-in after completing their one-time invitation, password setup, and TOTP enrollment. Super Admin can manage platform staff and review tenant rosters. Tenant Admin can manage only their own workspace. Server-side sessions and records are in memory for this demo.

With no mail configuration, invitations are captured in the process-local development outbox, rather than delivered externally. An email adapter can be configured using ASP_INVITE_EMAIL_WEBHOOK and ASP_INVITE_BASE_URL (both HTTPS), with an optional ASP_INVITE_EMAIL_TOKEN bearer secret. The adapter receives the recipient, name, invitation link, and expiry. Provision persistent identity storage and remove the localhost preview entry point before a production deployment.

## Access hardening and verification

Run `npm test` for the automated access, identity, session, and HTTP tests. Run `npm run build` for the frontend bundle. The local development server binds to localhost by default. Access tokens are required by the tenant and user-management APIs.

- `ASP_SESSION_LIFETIME_MINUTES` defaults to 480. `ASP_SESSION_IDLE_MINUTES` defaults to 30. Both accept whole minutes from 1 to 1440.
- `ASP_MFA_ENCRYPTION_KEY` accepts a 32-byte key encoded as 64 hex characters. Without it, a process-local random AES-GCM key is generated.
- Managed accounts require a fresh password and authenticator check after five minutes for covered privileged actions. The localhost developer identity is a separate preview mechanism.
- The preview bootstrap is available only from an unforwarded loopback request with a localhost host header. In the Vite preview server it is disabled by default. Set `ASP_ENABLE_LOCAL_PREVIEW=1` only to exercise a built bundle locally.
- `ASP_INVITE_EMAIL_WEBHOOK`, `ASP_INVITE_BASE_URL` and optional `ASP_INVITE_EMAIL_TOKEN` configure email delivery as described above.

This checkout still uses process-local tenant, user, entitlement, audit, and session storage. There is no production database or migration runner. Security event and action histories have no API update/delete operations, but their storage is neither durable nor independently tamper-protected. The Vite build is a frontend bundle. Live Peppol, SMP, PINT AE, FTA, billing and ERP adapters are absent, so this checkout is not a production deployment target.

A production deployment requires the actual application backend, identity data and tenant entitlement source, transactional migrations with a tested rollback, a shared session store, protected audit storage, provisioned mail and key management, and integration test environments. The preview identity must be excluded from that deployment.
