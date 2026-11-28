# Phase 2 data model

The existing preview store is keyed by tenant ID. Each new record separately identifies its legal entity with a legal entity ID. Company registration and contact fields reside in the organization profile, and tax identity fields belong to the owning entity in the canonical record. Existing onboarding records remain readable and are edited in place.

- Tenant type is Parent Company or Subsidiary. A subsidiary stores a reference to one eligible parent. The create flow rejects self-references, subsidiaries as parents, invalid parents, and chained parent links. A tenant's type and parent reference are read-only during editing.
- Branch records are embedded under their owning tenant's legal entity and have their own branch identifier and operational status. They use the entity's participant identity where configured.
- TRN and TIN are separate fields. A subsidiary receives neither identifier from its parent. The existing preview formats are checked locally. Potential duplicates are flagged by exact normalized name or matching registration number, TRN or TIN.
- The FTA Tax Group reference is independent of ownership. Fixture verification is visibly marked. Established legal and tax identity changes require platform approval.
- Peppol participant and SMP metadata are read from the selected tenant when present. The create flow never provisions participant IDs or reports actual network status.
- Documents contain metadata. Activity contains local events with timestamps and reasons where available.

Future self-onboarding should resolve or create the same canonical tenant and legal entity references after the authoritative appointment and identity checks. Backend integration needs database uniqueness and idempotency, validated ownership links, scoped authorization and delegation, verified tax and participant data, secure document handling and durable audit.
