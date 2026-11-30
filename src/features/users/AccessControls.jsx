import { Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

export function AccessTabs({ label, tabs, active, href }) {
  const navigate = useNavigate()
  return <>
    <nav className="tenant-detail-tabs super-tenant-tabs" aria-label={label}>
      {tabs.map(([id, title]) => <Link key={id} to={href(id)} aria-current={id === active ? 'page' : undefined}>{title}</Link>)}
    </nav>
    <label className="super-tenant-mobile-tabs">{label}<select value={active} onChange={event => navigate(href(event.target.value))}>{tabs.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
  </>
}

export function AccessSearch({ label, value, change }) {
  return <label className="tenant-search super-tenant-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label={label} placeholder={label} value={value} onChange={event => change(event.target.value)} /></label>
}

