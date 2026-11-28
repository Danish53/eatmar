# Phase 2 tenant module

The Super Admin tenant preview uses the established tenant routes and browser-session store. The directory adds summary counts, company type tabs, URL-based filters, date and country filters, sorting, pagination and a compact row menu. The create and edit screens share a step-based form with native validation, a searchable parent selector and a review step.

The detail page exposes legal and contact data, FTA Tax Group reference, corporate hierarchy, branches, Peppol information, document metadata and browser-local activity. A parent can open its subsidiaries from the structure view. Subsidiaries retain their own identity. The Phase 2 brief explicitly includes branches. Their add, view, edit and status controls are scoped to the selected legal entity. No separate location-management flow was added.

Preview status changes require a reason and use the existing transition model. The directory, details and activity history all read from the same tenant store. Development fixtures are fictional. Existing invitations, groups, managed routes, and live request code remain in place. Document upload, external tax verification, participant registration and durable audit require separate services.
