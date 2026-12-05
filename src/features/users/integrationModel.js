export const integrationPath = '/operations/integrations'
export const integrationApi = 'integrations'
export const connectorTypes = [['erp', 'ERP & SFTP'], ['key', 'API Key'], ['webhook', 'Webhook']]
export const integrationTabs = [['all', 'All'], ['erp', 'ERP & SFTP'], ['key', 'API Keys'], ['webhook', 'Webhooks']]
export const webhookEvents = ['Invoice sent', 'Invoice delivered', 'Invoice rejected', 'FTA reported', 'Payment overdue']
export const keyScopes = ['Read invoices', 'Write invoices', 'Read tenants', 'Manage integrations']
export const connectorStatuses = ['Draft', 'Testing', 'Connected', 'Failed', 'Disconnected']
export const typeLabel = type => connectorTypes.find(([id]) => id === type)?.[1] ?? '—'
export const connectorUrl = id => integrationPath + '/' + encodeURIComponent(id)

export function connectorStatus(row) {
  if (row.grantStatus === 'Revoked') return { value: 'Disconnected', reason: 'Grant revoked' }
  if (['Suspended', 'Archived'].includes(row.tenantStatus)) return { value: 'Disconnected', reason: 'Tenant ' + row.tenantStatus.toLowerCase() }
  return { value: connectorStatuses.includes(row.status) ? row.status : '—', reason: row.reason }
}

export function webhookProblem(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password && !url.hash) return ''
  } catch { /* A missing or invalid URL needs correction. */ }
  return 'Webhook URL must use HTTPS'
}

export function activationBlocker(row) {
  const status = connectorStatus(row)
  if (row.grantStatus === 'Revoked' || ['Suspended', 'Archived'].includes(row.tenantStatus)) return status.reason
  if (row.type === 'erp' && (row.draft || !row.specApproved)) return 'Approved provider spec required.'
  if (row.type === 'erp' && row.transport === 'SFTP' && !row.sshKeySet) return 'Set the SSH key in the secure vault.'
  if (row.testResult !== 'Pass') return 'Test must pass first.'
  return ''
}
