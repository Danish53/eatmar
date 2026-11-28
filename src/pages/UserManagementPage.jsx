import { NavLink, Navigate, useParams } from 'react-router-dom'
import RoleManagement from '../features/users/RoleManagement.jsx'
import UserDirectory from '../features/users/UserDirectory.jsx'
import UserManagement from '../features/users/UserManagement.jsx'

export default function UserManagementPage() {
  return <UserDirectory />
}

export function AccountWorkspace({ account, onSignOut, showRoles = false }) {
  const { tenantId } = useParams()
  if (!account) return <Navigate to="/account/sign-in" replace />
  if ((account.tenantId ?? undefined) !== tenantId) return <Navigate to={account.tenantId ? '/workspace/' + account.tenantId : '/staff-account'} replace />
  const users = account.permissions?.includes('users:view')
  const roles = account.permissions?.includes('roles:view')
  const workspace = '/workspace/' + encodeURIComponent(tenantId ?? '')
  return <main className="workspace-users tenants-view">
    <header className="page-heading">
      <div><h1>{account.tenantName}</h1><p>{account.name} · {account.role}</p></div>
      <button type="button" className="tenant-secondary" onClick={onSignOut}>Sign out</button>
    </header>
    {tenantId && (users || roles) && <nav className="tenant-detail-tabs" aria-label="Workspace access">
      {users && <NavLink to={workspace} end>Users</NavLink>}
      {roles && <NavLink to={workspace + '/roles'}>Roles & permissions</NavLink>}
    </nav>}
    {showRoles ? <RoleManagement tenantId={tenantId} />
      : <section className="panel">
        {users && tenantId ? <><h2 className="workspace-users-heading">Workspace users</h2><UserManagement tenantId={tenantId} /></>
          : <p className="tenant-muted">You are signed in to your account.</p>}
      </section>}
  </main>
}

