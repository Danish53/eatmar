# Phase 3 routes and components

| Route | Component and purpose |
| --- | --- |
| /onboarding/register | CustomerOnboardingPage registration |
| /onboarding/invitation/:inviteId | CustomerOnboardingPage invitation acceptance |
| /onboarding/application/:applicationId | CustomerOnboardingPage application progress, draft and correction |
| /onboarding/help | CustomerOnboardingPage help entry |
| /operations/onboarding | OnboardingManagementPage list and invitation workspace |
| /operations/onboarding/:applicationId | OnboardingManagementPage review |
| /onboarding/:tenantId | Existing business route, with preview handoff when a Phase 3 record exists |

OnboardingApplicationFields supplies reusable section controls and document metadata selection. TenantInviteDialog, TenantParentFields, DataTable, UserDialog, PageHeader, PageState and PasswordInput are reused. localTenantState owns browser-local writes and onboardingApplicationModel owns status and document requirements.
