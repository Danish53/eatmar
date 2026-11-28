import { userRequest } from '../users/api.js'

export function tenantRequest(path = '', options) {
  return userRequest('/api/tenants' + path, options)
}
