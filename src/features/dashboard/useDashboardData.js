import { useEffect, useState } from 'react'
import { tenantRequest } from '../tenants/api.js'
import { userRequest } from '../users/api.js'

const tenantStatuses = ['Active', 'In Onboarding', 'Suspended']

async function loadTenants(signal) {
  const queries = ['', ...tenantStatuses].map((status) => {
    const params = new URLSearchParams({ pageSize: '10' })
    if (status) params.set('status', status)
    return tenantRequest('?' + params, { signal })
  })
  const [all, ...counts] = await Promise.all(queries)
  return { total: all.total, items: tenantStatuses.map((status, index) => [status, counts[index].total]) }
}

function initialSources() {
  return { tenants: { loading: true }, users: { loading: true }, activity: { loading: true }, updated: null }
}

export function useDashboardData(revision) {
  const [sources, setSources] = useState(initialSources)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const loads = {
      tenants: () => loadTenants(signal),
      users: () => userRequest('overview', { signal }),
      activity: () => userRequest('security-events', { signal }),
    }

    setSources((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(loads).map((key) => [key, { ...current[key], loading: true, error: null }])),
    }))

    for (const [key, load] of Object.entries(loads)) {
      load().then((data) => {
        if (!signal.aborted) setSources((current) => ({ ...current, [key]: { data }, updated: new Date() }))
      }).catch((error) => {
        if (!signal.aborted) setSources((current) => ({ ...current, [key]: { error: error.message } }))
      })
    }
    return () => controller.abort()
  }, [revision])

  return sources
}
