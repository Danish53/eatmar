export const emaraTaxSource = 'EmaraTax referral'
export const setupPending = 'Approved - Setup Pending'
export const applicationStatus = (status) => status === 'Approved' ? setupPending : status
export const appointmentBlocker = (application) => {
  if (!application.appointment?.reviewedAt) return 'Review the EmaraTax appointment evidence before approval.'
  return ''
}
export const applicationStatuses = ['Draft', 'Submitted', 'Under Review', 'Action Required', setupPending, 'Rejected']
export const reviewable = (application) => ['Submitted', 'Under Review'].includes(application.status)
export const applicationSections = [['company', 'Company information'], ['tax', 'Legal & tax'], ['structure', 'Company structure'], ['network', 'Peppol & e-invoicing'], ['admin', 'Administrator'], ['documents', 'Documents']]
export const fileLimit = 10 * 1024 * 1024
export const documentTypes = [
  ['licence', 'Trade licence', () => true],
  ['registration', 'Company registration certificate', () => true],
  ['vat', 'VAT registration certificate', (draft) => draft.tax?.vat === 'Registered'],
  ['tax', 'Tax registration document', () => false],
  ['signatory', 'Authorized signatory document', () => false],
  ['support', 'Supporting document', () => false],
]
export const requiredDocuments = (draft) => documentTypes.filter(([, , required]) => required(draft))
export const completion = (draft) => Math.round(100 * ['company', 'tax', 'structure', 'network', 'admin'].filter((key) => draft[key]?.complete).length / 6 + (requiredDocuments(draft).every(([id]) => draft.documents?.[id]) ? 100 / 6 : 0))
export const invitationStatus = (invite) => invite.status === 'Sent' && Date.parse(invite.expiresAt) <= Date.now() ? 'Expired' : invite.status

export function submissionProblem(draft) {
  if (['company', 'tax', 'structure', 'network', 'admin'].some((key) => !draft[key]?.complete)) return 'Complete company, tax, structure, network and administrator information.'
  if (draft.tax?.vat === 'Registered' && !draft.tax.trn?.trim()) return 'Enter the TRN for the VAT-registered company.'
  if (requiredDocuments(draft).some(([id]) => !draft.documents?.[id])) return 'Select all required documents.'
  if (Object.values(draft.documents ?? {}).some((doc) => ['Rejected', 'Expired'].includes(doc.status))) return 'Replace rejected or expired documents.'
  return ''
}
