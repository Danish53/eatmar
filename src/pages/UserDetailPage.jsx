import { useParams, useSearchParams } from 'react-router-dom'
import { UserDetail } from '../features/users/UserDetail.jsx'

export default function UserDetailPage() {
  const { userId } = useParams()
  const [params] = useSearchParams()
  const tenant = params.get('tenant')
  return <UserDetail key={userId + ':' + tenant} id={userId} tenant={tenant} tab={params.get('tab')} />
}
