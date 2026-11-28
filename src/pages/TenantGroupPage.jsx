import { Navigate, useLocation, useParams } from 'react-router-dom'

export default function TenantGroupPage() {
  const { tenantId } = useParams()
  const { state } = useLocation()
  return <Navigate to={'/operations/tenants/' + encodeURIComponent(tenantId) + '?tab=structure'} state={state} replace />
}
