import { useEffect, useState } from 'react'
import { userRequest } from './api.js'

export function useUserData(path, revision = 0, retainBy = null) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    userRequest(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, revision, data, retainBy }) })
      .catch((error) => { if (!controller.signal.aborted) setResult({ path, revision, error: error.message }) })
    return () => controller.abort()
  }, [path, revision, retainBy])
  if (result?.path === path && result.revision === revision) return result
  return retainBy !== null && result?.retainBy === retainBy ? { data: result.data, loading: true } : {}
}

