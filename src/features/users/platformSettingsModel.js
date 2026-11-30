export const platformSections = ['platform', 'security', 'billing', 'invoicing']
export const sectionTitles = { platform: 'Platform', security: 'Security', billing: 'Free Quota & Billing', invoicing: 'Invoicing, Retention & Notifications' }

export const platformDefaults = Object.freeze({
  platform: Object.freeze({ name: 'atmar', supportEmail: '', timeZone: 'Asia/Dubai', currency: 'AED', language: 'English' }),
  security: Object.freeze({ platformMfa: true, tenantMfa: 'tenant', sessionMinutes: 60, inviteHours: 2 }),
  billing: Object.freeze({
    freeAllowance: '100 free services per year, per End-User / TIN, counted sent + received.',
    freeReset: 'Resets on the agreement-signature anniversary, NOT on 1 January and NOT with the billing period.',
    freeCounting: 'Each successfully exchanged document counts 1, sent or received, including credit notes. A retry or failed send of the same Invoice UUID counts 0. Never pool the 100 across TINs.',
    usageAllowance: 'Free Allowance 100 / year per TIN',
    usageReset: 'Free invoice reset: Agreement-signature anniversary',
    overLimit: 'Sending stops at limit, receiving never stops', graceDays: 7,
  }),
  invoicing: Object.freeze({ invoiceFormat: 'PINT-AE 1.0.5 (mandatory from 3 Dec 2026)', retention: 'Invoices and audit logs kept 5 years (7 years for real-estate tenants).', emailNotifications: true, highPriorityHours: 2 }),
})
export const inviteDuration = settings => settings.security.inviteHours * 3_600_000
