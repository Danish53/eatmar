import { Link } from 'react-router-dom'
import { formatTenantDate } from '../tenants/model.js'

export default function ExpiringUsersPanel({ users = [] }) {
  return <section className="panel summary">
    <div className="panel-heading"><div><h2>Expiring users</h2><p>{users.length} {users.length === 1 ? 'account' : 'accounts'} due to expire in the next 30 days</p></div><Link to="/operations/users?expiring=1">View platform staff</Link></div>
    {users.length ? <ul className="support-list">{users.slice(0, 5).map((user) => (
      <li key={user.id}><Link to={user.tenantId ? '/operations/tenants/' + encodeURIComponent(user.tenantId) + '?tab=users&expiring=1' : '/operations/users?expiring=1'}>
        <span>{user.name} · {user.tenantName}</span><strong>{formatTenantDate(user.expiry)}</strong>
      </Link></li>
    ))}</ul> : <p className="tenant-muted">No users are due to expire.</p>}
  </section>
}

