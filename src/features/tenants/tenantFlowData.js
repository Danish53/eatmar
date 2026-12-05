import { useEffect, useState } from 'react'
import { readManagedAccount, userRequest } from '../users/api.js'
import { changeLocalTenant, inviteLocalTenant, saveLocalOnboarding, submitLocalOnboarding } from './localTenantState.js'

export const isTenantPreview = () => !readManagedAccount() && sessionStorage.getItem('asp-demo-session') === 'active'
export const tenantsApi = '/api/super-admin/tenants'
export const groupsApi = '/api/super-admin/groups'
export const tenantApi = (id) => tenantsApi + '/' + encodeURIComponent(id)

export function useTenantResource(path, revision = 0) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    userRequest(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ path, revision, data }) },
      (error) => { if (!controller.signal.aborted) setResult({ path, revision, error }) },
    )
    return () => controller.abort()
  }, [path, revision])
  return path && result?.path === path && result.revision === revision ? result : {}
}

export const resourceRows = (data) => data?.rows ?? data?.items ?? data?.records ?? (Array.isArray(data) ? data : [])
export const tenantIdOf = (row) => row.uuid ?? row.tenantId ?? row.id
export const tenantDisplayStatus = (row) => (row.grant?.status ?? row.grantStatus) === 'Revoked' ? 'Disconnected' : row.status === 'Disconnected' ? 'Archived' : row.status
export const sourceLabel = (value) => value === 'EmaraTax' ? 'EmaraTax appointment' : value

export async function sendTenantInvite(values) {
  if (isTenantPreview()) return inviteLocalTenant(values)
  return userRequest(tenantsApi + '/invite', { data: values })
}

export async function tenantAction(id, action, values = {}) {
  if (isTenantPreview()) return changeLocalTenant(id, action, values)
  const paths = { resend: '/resend-invite', 'revoke-invite': '/revoke-invite', 'delete-invite': '/delete-invite', status: '/status', grant: '/grant/revoke', invite: '/users/invite', branch: '/branches', retry: '/invoices/' + encodeURIComponent(values.invoiceId ?? '') + '/retry-fta' }
  return userRequest(tenantApi(id) + paths[action], { data: values })
}

export async function onboardingAction(id, step, values) {
  if (isTenantPreview()) {
    if (step === 'invite') return changeLocalTenant(id, 'invite', values)
    if (step === 'submit') return submitLocalOnboarding(id)
    return saveLocalOnboarding(id, step, values)
  }
  const path = step === 'invite' ? '/invite-user' : step === 'submit' ? '/submit' : '/steps/' + (step + 1)
  return userRequest('/api/onboarding/' + encodeURIComponent(id) + path, { data: values })
}
