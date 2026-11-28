import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'

export default function FoundationPage({ item, account, denied = false, missing = false }) {
  const [params] = useSearchParams()
  const profile = item?.id === 'settings' && params.get('section') === 'profile'
  const title = denied ? 'Not authorised' : missing ? 'Page not found' : profile ? 'Profile settings' : item.label
  return <section className={denied ? 'foundation-denied tenants-view' : 'tenants-view'}>
    <PageHeader title={title} description={item?.planned} actions={(denied || missing) && <Link className="tenant-secondary" to={account?.tenantId ? '/workspace/' + encodeURIComponent(account.tenantId) : '/dashboard'}>Back to workspace</Link>} />
    <div className="panel">
      {profile && <dl className="tenant-facts foundation-profile"><div><dt>Name</dt><dd>{account?.name ?? 'Super Admin'}</dd></div><div><dt>Role</dt><dd>{account?.role ?? 'Platform team'}</dd></div></dl>}
      <PageState type={denied ? 'error' : 'empty'} message={denied ? 'Your current account cannot access this workspace.' : missing ? 'The requested page is unavailable.' : profile ? 'Editing account settings is planned for a later phase.' : 'Module implementation planned for a later phase.'} />
    </div>
  </section>
}
