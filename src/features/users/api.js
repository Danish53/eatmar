import { staticPreview } from '../../app/previewMode.js'

export const onboardingDraftKey = 'asp-tenant-onboarding-draft:'
const tokenKey = 'asp-user-management-token'
const accountKey = 'asp-managed-account'
const previewInstanceKey = 'asp-preview-server-instance'
let bootstrap
let stepUp

async function request(path, data, token, signal) {
  if (staticPreview) throw new Error('This action is unavailable in the static preview.')
  const endpoint = path.startsWith('/api/') ? path : '/api/user-management/' + path
  const response = await fetch(endpoint, {
    method: data ? 'POST' : 'GET',
    headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    signal,
  })
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('User management API is unavailable.')
  const result = await response.json()
  if (!response.ok) throw Object.assign(new Error(result.error ?? 'The request failed.'), { status: response.status, serverInstance: result.serverInstance, code: result.code, existingUser: result.existingUser })
  return result
}

export function readManagedAccount() {
  if (staticPreview) return null
  try { return JSON.parse(sessionStorage.getItem(accountKey)) } catch { return null }
}

export function storePreviewSession(session) {
  sessionStorage.setItem(tokenKey, session.token)
  sessionStorage.setItem(previewInstanceKey, session.serverInstance)
}

export function storeManagedSession({ token, account }) {
  sessionStorage.setItem(tokenKey, token)
  sessionStorage.setItem(accountKey, JSON.stringify(account))
}

export function clearUserSession() {
  const token = sessionStorage.getItem(tokenKey)
  sessionStorage.removeItem(tokenKey)
  sessionStorage.removeItem(accountKey)
  sessionStorage.removeItem(previewInstanceKey)
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(onboardingDraftKey)) sessionStorage.removeItem(key)
  }
  if (token && !staticPreview) request('sign-out', {}, token).catch(() => {})
}

async function getPreviewToken() {
  bootstrap ??= request('preview-session', {}).finally(() => { bootstrap = undefined })
  const session = await bootstrap
  if (sessionStorage.getItem('asp-demo-session') !== 'active' || readManagedAccount()) {
    request('sign-out', {}, session.token).catch(() => {})
    throw new Error('Your session ended. Sign in again.')
  }
  storePreviewSession(session)
  return session.token
}

function confirmIdentity(token) {
  if (stepUp?.token === token) return stepUp.promise
  let resolve
  let reject
  const promise = new Promise((success, failure) => { resolve = success; reject = failure })
  const challenge = { token, promise }
  stepUp = challenge
  const finish = (callback) => {
    if (stepUp === challenge) stepUp = undefined
    callback()
  }
  const handled = !window.dispatchEvent(new CustomEvent('asp-confirm-identity', {
    cancelable: true,
    detail: {
      verify: async (credentials) => {
        await request('step-up', credentials, token)
        finish(resolve)
      },
      cancel: () => finish(() => reject(new Error('Authentication cancelled.'))),
    },
  }))
  if (!handled) finish(() => reject(new Error('Confirm your identity and try again.')))
  return promise
}

export async function userRequest(path, { data, signal, publicRequest = false } = {}) {
  if (staticPreview) {
    if (signal?.aborted) throw new DOMException('Request aborted.', 'AbortError')
    if (data || publicRequest || sessionStorage.getItem('asp-demo-session') !== 'active') throw new Error('This action is unavailable in the static preview.')
    const { staticUserRequest } = await import('./staticUserPreview.js')
    return staticUserRequest(path)
  }
  if (publicRequest) return request(path, data, null, signal)

  const preview = sessionStorage.getItem('asp-demo-session') === 'active' && !readManagedAccount()
  const storedToken = sessionStorage.getItem(tokenKey)
  const storedInstance = sessionStorage.getItem(previewInstanceKey)
  const token = storedToken || (preview ? await getPreviewToken() : null)

  try {
    return await request(path, data, token, signal)
  } catch (error) {
    if (error.code === 'STEP_UP_REQUIRED' && token && !signal?.aborted) {
      await confirmIdentity(token)
      return request(path, data, token, signal)
    }
    if (!preview || error.status !== 401 || !error.serverInstance || signal?.aborted) throw error

    if (error.serverInstance === (storedToken ? storedInstance : sessionStorage.getItem(previewInstanceKey))) {
      window.dispatchEvent(new Event('asp-preview-session-ended'))
      throw error
    }

    const currentToken = sessionStorage.getItem(tokenKey)
    const renewed = currentToken && currentToken !== token ? currentToken : await getPreviewToken()
    return request(path, data, renewed, signal)
  }
}
