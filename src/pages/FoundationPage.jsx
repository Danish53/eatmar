import { Activity, ArrowLeft, Headphones } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader, PageState } from '../components/FoundationUI.jsx'
import '../styles/foundation.css'

export default function FoundationPage({ item, account, denied = false, missing = false }) {
  const [params] = useSearchParams()
  const profile = item?.id === 'settings' && params.get('section') === 'profile'
  const comingSoon = !denied && !missing && Boolean(item?.planned)
  const ComingSoonIcon = item?.id === 'monitoring' ? Activity : Headphones
  const title = denied ? 'You do not have permission to view this page' : missing ? 'Page not found' : profile ? 'Profile settings' : item.label
  return <section className={denied ? 'foundation-denied tenants-view' : 'tenants-view'}>
    <PageHeader title={title} description={comingSoon ? 'A new workspace capability is on the way.' : item?.planned} actions={(denied || missing) && <Link className="tenant-secondary" to={account?.tenantId ? '/workspace/' + encodeURIComponent(account.tenantId) : '/dashboard'}>Back to workspace</Link>} />
    {comingSoon ? <section className="panel foundation-coming-soon" aria-labelledby="coming-soon-title">
      <span className="foundation-coming-soon-icon"><ComingSoonIcon size={25} aria-hidden="true" /></span>
      <div className="foundation-coming-soon-content">
        <span className="foundation-coming-soon-badge">Coming soon</span>
        <h2 id="coming-soon-title">{item.label} is being prepared</h2>
        <p>{item.planned}</p>
        <p className="foundation-coming-soon-note">This workspace is not available yet. Please check back soon.</p>
        <Link className="tenant-secondary" to="/dashboard"><ArrowLeft size={15} aria-hidden="true" /> Back to Overview</Link>
      </div>
    </section> : <div className="panel">
      {profile && <dl className="tenant-facts foundation-profile"><div><dt>Name</dt><dd>{account?.name ?? 'Super Admin'}</dd></div><div><dt>Role</dt><dd>{account?.role ?? 'Platform team'}</dd></div></dl>}
      <PageState type={denied ? 'error' : 'empty'} message={denied ? 'Your current account cannot access this workspace.' : missing ? 'The requested page is unavailable.' : profile ? 'Editing account settings is planned for a later phase.' : 'This workspace feature is not available yet.'} />
    </div>}
  </section>
}
