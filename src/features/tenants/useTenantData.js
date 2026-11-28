import { useEffect, useState } from 'react'
import { tenantRequest } from './api.js'

export function useTenantData(path, revision = 0) {
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    tenantRequest(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, revision, data }) })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ path, revision, error: error.message })
      })
    return () => controller.abort()
  }, [path, revision])

  return result?.path === path && result.revision === revision ? result : {}
}

