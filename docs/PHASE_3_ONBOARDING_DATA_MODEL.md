# Phase 3 onboarding data model

A canonical preview tenant carries one onboarding application and the current invitation when applicable. The application has its own ID, source, contact identity, draft sections, lifecycle, submission timestamp, review events and correction requests. The invitation has a separate ID, contact, lifecycle and expiry. The browser retains an application reference for resumption. Form passwords are temporary and omitted from persistence.

Invited customers are linked by the preview invitation and its email. Self-registration reuses an unambiguous non-fixture email match. The frontend stops on ambiguous matches and existing duplicate identifier checks. Parent and subsidiary references remain explicit. Branches stay embedded under their legal entity. A Tax Group reference is independent of the corporate hierarchy. Peppol values are customer-provided data.

Documents contain type, file name, size, selected date, status and reason. Corrections record section, optional document, reason and the pre-correction value used to check resubmission. Review events contain action, actor, timestamp and relevant notes. Application, invitation, document and operational tenant statuses are distinct.

The production model requires verified identity matching, scoped access, durable immutable history, invitation delivery, secure content storage and an approved UAE rule set including VAT group exceptions.
