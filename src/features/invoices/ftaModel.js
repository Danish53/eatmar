export const tddStatuses = ['Not reported', 'Reporting', 'Reported', 'Confirmed', 'Rejected', 'Withdrawn']
export const tddHelp = {
  'Not reported': 'No reporting data is available for this invoice yet.',
  Reporting: 'Submission sent. Waiting for an FTA response.',
  Reported: 'FTA received the submission. Confirmation is pending.',
  Confirmed: 'FTA confirmation arrived. The invoice is complete.',
  Rejected: 'FTA rejected the submission or reporting could not be completed.',
  Withdrawn: 'The report was withdrawn after buyer rejection.',
}
export const tddPlaceholder = 'A TDD submission is generated when the invoice is reported. The FTA response and any confirmation details will appear here once reporting succeeds.'
const state = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
export const invalidC3 = row => [row.c3ValidationStatus, row.validationStatus, row.validation?.status, row.validation].some(value => ['failed', 'rejected', 'not_compliant', 'not compliant'].includes(state(value)))
export function tddStatus(row) {
  if (invalidC3(row)) return 'Not reported'
  const value = state(row.tddStatus ?? row.ftaStatus ?? row.fta ?? row.reporting?.status ?? row.reporting)
  if (['failed', 'not_compliant', 'not compliant'].includes(value)) return 'Rejected'
  if (['retry pending', 'pending submission', 'in progress'].includes(value)) return 'Reporting'
  return tddStatuses.find(status => status.toLowerCase() === value) ?? 'Not reported'
}
export function peppolStatus(value) {
  if (state(value) === 'delivered') return 'Delivered'
  if (['failed', 'rejected'].includes(state(value))) return 'Failed'
  return 'Pending'
}
export function tddEvidence(row) {
  const detail = row.reportingEvidence ?? row.reporting ?? {}
  const error = row.ftaError?.message ?? row.ftaErrorMessage ?? detail.error?.message ?? detail.safeDetails
  return {
    id: row.tddId ?? detail.tddId, attempted: row.lastAttemptedAt ?? row.ftaLastAttemptedAt ?? detail.lastAttemptedAt ?? detail.submittedAt,
    submitted: detail.submittedAt ?? row.tddSubmittedAt, confirmation: row.ftaConfirmationReference ?? detail.confirmationReference,
    confirmedAt: row.ftaConfirmedAt ?? detail.confirmedAt, error: row.reporting === 'Rejected' ? error || 'FTA rejection details are unavailable.' : undefined,
    withdrawalReason: row.withdrawalReason ?? detail.withdrawalReason, correctionNumber: row.correctionInvoiceNumber ?? detail.correctionInvoiceNumber,
    correctionDocumentId: row.correctionDocumentId ?? detail.correctionDocumentId,
  }
}
export const ftaAmount = row => row.currency === 'AED' && row.gross != null && Number.isFinite(Number(row.gross)) ? new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(row.gross)) : '—'
export const directionLabel = direction => direction === 'AP' ? 'AP (Received)' : 'AR (Sent)'
export const ftaRetryAllowed = (row, preview) => row.reporting === 'Rejected' && !invalidC3(row) &&
  !row.rejectionRetried && (preview ? row.demo === true && Boolean(row.originalTransactionRef) : Boolean(row.uuid && row.rejectionId && row.retryAvailable === true))
