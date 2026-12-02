import { Suspense, useEffect, useRef, useState } from 'react'
import TenantEnvironmentBanner from '../features/tenants/TenantEnvironmentBanner.jsx'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, ChevronRight, CircleHelp, Layers3, Menu, Search, X } from 'lucide-react'
import { canOpen, currentNavigation, navigation, navigationUrl } from '../app/navigation.js'
import logo from '../assets/logo.png'
import { PageErrorBoundary, PageState } from './FoundationUI.jsx'
import ProfileDropdown from './ProfileDropdown.jsx'
import { loadPlatformPolicy, usePlatformPolicy } from '../features/users/platformPolicy.js'
import { UserDialog } from '../features/users/UserAdminControls.jsx'
import '../styles/foundation.css'

export default function AdminLayout({ onSignOut, account }) {
  const { platform } = usePlatformPolicy()
  useEffect(() => { loadPlatformPolicy().catch(() => {}) }, [account])
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const menuButton = useRef(null)
  const closeButton = useRef(null)
  const sidebar = useRef(null)
  const current = currentNavigation(pathname, search)
  const visible = navigation.filter((group) => !group.hidden).map((group) => ({ ...group, items: group.items.filter((item) => !item.hidden && canOpen(item, account)) })).filter(({ items }) => items.length)

  useEffect(() => {
    if (menuOpen) closeButton.current?.focus()
  }, [menuOpen])

  useEffect(() => {
    const desktop = matchMedia('(min-width: 821px)')
    function closeOnDesktop(event) {
      if (event.matches) setMenuOpen(false)
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  function closeMenu() {
    setMenuOpen(false)
    requestAnimationFrame(() => menuButton.current?.focus())
  }

  function onSidebarKey(event) {
    if (!menuOpen) return
    if (event.key === 'Escape') closeMenu()
    if (event.key !== 'Tab') return
    const focusable = [...sidebar.current.querySelectorAll('a, button')].filter((element) => element.offsetWidth)
    const first = focusable[0]
    const last = focusable.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }

  const searchResults = visible.flatMap(group => group.items.map(item => ({ ...item, group: group.label }))).filter(({ label, keywords = [] }) => [label, ...keywords].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  const maySupport = canOpen({ permission: 'support:view' }, account)

  return <div className="admin-shell">
    {menuOpen && <button className="scrim" tabIndex={-1} aria-label="Close navigation" onClick={closeMenu} />}
    <aside ref={sidebar} id="sidebar" className={menuOpen ? 'sidebar is-open' : 'sidebar'} onKeyDown={onSidebarKey}>
      <div className="sidebar-brand">
        <img className="sidebar-logo" src={logo} alt={platform.name} width={680} height={228} />
        <button ref={closeButton} className="icon-button mobile-close" type="button" aria-label="Close navigation" onClick={closeMenu}><X size={20} /></button>
      </div>
      <nav aria-label="Administration">
        {visible.map(({ label, items }) => <div className="nav-group" key={label}><p>{label}</p>
          {items.map((item) => <Link key={item.id} to={navigationUrl(item)} title={item.label} aria-label={item.label} aria-current={current?.id === item.id ? 'page' : undefined} className={current?.id === item.id ? 'active' : undefined} onClick={() => { if (menuOpen) closeMenu() }}>
            <item.icon size={17} aria-hidden="true" /><span>{item.label}</span>
          </Link>)}
        </div>)}
      </nav>
    </aside>
    <div className="workspace" inert={menuOpen || undefined}>
      <header className="topbar">
        <button ref={menuButton} type="button" className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={menuOpen} aria-controls="sidebar" onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/dashboard"><Layers3 size={17} aria-hidden="true" /><span>{platform.name}</span></Link>
          <ChevronRight size={14} aria-hidden="true" /><span className="current-crumb" aria-current="page">{current?.label ?? 'Workspace'}</span>
        </nav>
        <div className="foundation-top-actions">
          <button type="button" className="icon-button" aria-label="Search workspace" title="Search workspace" onClick={() => { setQuery(''); setSearchOpen(true) }}><Search size={18} /></button>
          <button type="button" className="icon-button" aria-label="Notifications" title="Notifications" popoverTarget="foundation-notice"><Bell size={18} /></button>
          <section id="foundation-notice" popover="auto" className="panel foundation-notifications"><h2>Notifications</h2><p>No notifications available. Live alerts appear once monitoring is connected.</p></section>
          {maySupport && <Link to="/operations/support-tickets" className="icon-button" aria-label="Help and support" title="Help and support"><CircleHelp size={18} /></Link>}
          <ProfileDropdown onSignOut={onSignOut} name={account?.name} role={account?.role} />
        </div>
      </header>
      <main className="main-content">
        <PageErrorBoundary key={pathname}>
          <Suspense fallback={<PageState type="loading" message="Loading workspace..." />}>
            <TenantEnvironmentBanner environment={account?.environment} />
            <Outlet />
          </Suspense>
        </PageErrorBoundary>
      </main>
    </div>
    {searchOpen && <UserDialog title="Search Workspace" className="foundation-search-dialog" showClose hideCancel label="Open first result"
      close={() => setSearchOpen(false)} submitDisabled={!searchResults.length} submit={event => {
        event.preventDefault()
        if (!searchResults.length) return
        setSearchOpen(false)
        navigate(navigationUrl(searchResults[0]))
      }}>
      <div className="foundation-search-input"><Search size={17} aria-hidden="true" />
        <input type="search" aria-label="Search pages" placeholder="Search pages…" value={query} onChange={event => setQuery(event.target.value)} autoFocus />
      </div>
      {searchResults.length ? <ul className="foundation-search-results" aria-label="Matching pages">{searchResults.map(item =>
        <li key={item.id}><Link to={navigationUrl(item)} onClick={() => setSearchOpen(false)}>
          <span className="foundation-search-icon"><item.icon size={16} aria-hidden="true" /></span>
          <span><strong>{item.label}</strong><small>{item.group}</small></span><ChevronRight size={14} aria-hidden="true" />
        </Link></li>)}</ul> : <p className="foundation-search-empty" role="status">No pages match your search.</p>}
    </UserDialog>}
  </div>
}
