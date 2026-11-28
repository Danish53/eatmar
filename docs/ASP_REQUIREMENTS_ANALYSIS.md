# ASP requirements analysis

Phase 0 provisional baseline. The supplied prompt and existing conversation define product intent. The named development specification was not available for reconciliation.

## Organization and access

| Concept | Meaning and contract needed |
|---|---|
| Customer account | Commercial/customer relationship with the ASP. Confirm whether an account can cover several legal entities and how the billing owner is represented |
| Parent company | A legal entity in a corporate ownership relationship or a billing group parent. Ownership and billing are separate fields |
| Subsidiary | Separate legal entity with its own verification, applicable TRN/TIN, participant record and onboarding. Explicitly grant group or tenant access |
| Legal entity | Record for the business itself, its licence and verification evidence. Tax IDs and network registrations reference this record |
| Branch | Operating unit of a legal entity unless official requirements establish otherwise. Show the owning entity and identifier relationship. A location remains a physical site |
| FTA Tax Group | Tax relationship with a representative and member records. Model separately from ownership, invoices and billing groups |
| Peppol participant | Registered network identity with scheme/value, authorized documents, environment and registration state. Confirm scheme and identifier mappings with the approved integration contract |

A customer account may reference a billing owner. A group links parent and separately onboarded tenants. A tenant represents its legal entity. The entity can have branches, locations, tax profile, verification and participant records. A group does not acquire a TIN, Participant ID or pooled quota. Parent-to-subsidiary access requires an explicit grant. Branch membership does not carry tenant-wide privileges.

## Workflow and evidence

| Stage | UI responsibility | Source for final status |
|---|---|---|
| Taxpayer onboarding | Explain taxpayer-led selection/appointment in EmaraTax and show grant progress | Official appointment lifecycle and verified grant from the integration |
| ASP customer onboarding | Invite prospect, collect missing data, link agreement, submit approval | ASP onboarding contract. An invitation alone establishes no official appointment |
| Legal entity verification | Show licence, document review, review reason and outcome | Evidence provider and named approval |
| Tax identity verification | Show TRN/TIN separately, duplicates and Tax Group relationships | Authoritative tax identity data and verified evidence |
| Peppol participant registration | Show scheme, participant metadata, supported document types and environment | Access Point/SMP integration |
| Invoice validation | Show document type, PINT AE release and validation errors | Contracted schema/Schematron validation |
| Invoice transmission | Show outgoing transport, message identifiers and delivery status | Access Point events |
| Invoice receipt | Show incoming AP record and receipt events | Receiving ASP and delivery events |
| FTA reporting | Show tax-data reporting status, reference and errors separately from delivery | Confirmed TDD and reporting events |
| Acknowledgement and reconciliation | Correlate invoice, transport acknowledgement, tax report and reconciliation outcomes | Confirmed identifiers and event streams |

The Ministry of Finance describes supplier-to-ASP validation, conversion to compliant XML, exchange between provider corners, parallel reporting to Corner 5 and message-level status. The FTA distinguishes EmaraTax appointment from direct invoice exchange and describes decentralized SMP. PINT AE supplies document and validation rules. Treat UBL/XML syntax, code lists and PINT AE validation as versioned inputs. Pin the exact approved release before integration. [MoF eInvoicing portal](https://mof.gov.ae/en/about-us/initiatives/einvoicing/0/) · [FTA eInvoicing FAQ](https://tax.gov.ae/en/taxes/Vat/uae.einvoicing.aspx) · [OpenPeppol UAE specifications](https://docs.peppol.eu/poac/ae/) · [PINT AE 1.0.5 release notes](https://docs.peppol.eu/poac/ae/v1.0.5/pint-ae/specialized-release-notes/)

## Product constraints and confirmation points

- Treat dashboard figures, support, security, audit, plans, billing, integrations and platform settings as cross-cutting operations. Each view needs an environment, scope, capable operator and auditable state transition.
- For tenant and invoice screens, preserve existing product decisions on no hard delete, named approval, MFA, separate AR/AP and delivery versus FTA status. Show tax-report retry separately from invoice delivery and use authoritative capability/reason data. A disconnected grant requires server-side enforcement.
- Verify specific EmaraTax callbacks, scopes, consent and grant names, idempotency expectations and production routes with the appointed integration team. No official API contract is assumed here.
- Verify Participant ID scheme/mapping, TRN/TIN formats and exceptions, VAT group identifier handling, legal correction rules, deadline clocks, reporting error codes and eligible retries against current official material and signed interfaces.
- Confirm plan quota, agreement anniversary, certificate alerts, evidence retention and activation policies. Treat the existing 100-free allowance, a 14-day UI clock and 2-hour preview invite as product/preview settings pending confirmation. Confirm credentials, SFTP and webhook status contracts with platform owners.
- The Ministry portal links to updated decisions and the FTA FAQ may retain historical references. Resolve apparent policy differences with the product or compliance owner. [MoF legislative and supporting documents](https://mof.gov.ae/en/about-us/initiatives/einvoicing/0/)
