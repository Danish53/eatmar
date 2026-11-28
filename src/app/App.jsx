import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import CustomerOnboardingPage from '../pages/CustomerOnboardingPage.jsx'
import AdminLayout from '../components/AdminLayout.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import TenantOnboardingPage from '../pages/TenantOnboardingPage.jsx'
import ManagedAccountPage from '../pages/ManagedAccountPage.jsx'
import { AccountWorkspace } from '../pages/UserManagementPage.jsx'
import { clearUserSession, readManagedAccount, storeManagedSession, storePreviewSession, userRequest } from '../features/users/api.js'
import ConfirmIdentityDialog from '../features/users/ConfirmIdentityDialog.jsx'

import { workspaceRoutes, WorkspaceAccess } from './workspaceRoutes.jsx'
import { navigationItems } from './navigation.js'
import FoundationPage from '../pages/FoundationPage.jsx'
import PasswordRecoveryPage from '../pages/PasswordRecoveryPage.jsx'
import { staticPreview } from './previewMode.js'

const settings = navigationItems.find(({ id }) => id === 'settings')
const sessionKey = 'asp-demo-session'

export default function App() {
  const [account, setAccount] = useState(readManagedAccount)
  const [signedIn, setSignedIn] = useState(() => sessionStorage.getItem(sessionKey) === 'active' || Boolean(account && !account.tenantId))

  const accountHome = account?.tenantId ? '/workspace/' + encodeURIComponent(account.tenantId) : '/staff-account'

  useEffect(() => {
    if (!account) return
    const controller = new AbortController()
    function verifySession() {
      userRequest('session', { signal: controller.signal }).then((latest) => {
        if (!controller.signal.aborted && JSON.stringify(latest) !== JSON.stringify(account)) setAccount(latest)
      }).catch((failure) => {
        if (!controller.signal.aborted && failure.status === 401) {
          clearUserSession()
          setAccount(null)
          setSignedIn(false)
        }
      })
    }
    verifySession()
    const timer = setInterval(verifySession, 15000)
    return () => { clearInterval(timer); controller.abort() }
  }, [account])

  useEffect(() => {
    function endPreviewSession() {
      sessionStorage.removeItem(sessionKey)
      clearUserSession()
      setSignedIn(false)
    }
    window.addEventListener('asp-preview-session-ended', endPreviewSession)
    return () => window.removeEventListener('asp-preview-session-ended', endPreviewSession)
  }, [])

  function signInManaged(session) {
    sessionStorage.removeItem(sessionKey)
    clearUserSession()
    storeManagedSession(session)
    setAccount(session.account)
    setSignedIn(!session.account.tenantId)
  }

  async function signIn() {
    const session = staticPreview ? null : await userRequest('preview-session', { data: {}, publicRequest: true })
    clearUserSession()
    setAccount(null)
    sessionStorage.setItem(sessionKey, 'active')
    if (session) storePreviewSession(session)
    setSignedIn(true)
  }

  function signOut() {
    sessionStorage.removeItem(sessionKey)
    clearUserSession()
    setAccount(null)
    setSignedIn(false)
  }

  return (
    <BrowserRouter>
      <ConfirmIdentityDialog />
      <Routes>
        <Route path="/account/sign-in" element={staticPreview ? <Navigate to="/login" replace /> : signedIn ? <Navigate to="/dashboard" replace /> : account ? <Navigate to={accountHome} replace /> : <ManagedAccountPage onSignIn={signInManaged} />} />
        <Route path="/accept-invitation/:token" element={staticPreview ? <FoundationPage missing /> : account ? <Navigate to={signedIn ? '/dashboard' : accountHome} replace /> : <ManagedAccountPage invitation onSignIn={signInManaged} />} />
        <Route path="/workspace/:tenantId/roles" element={<AccountWorkspace account={account} onSignOut={signOut} showRoles />} />
        <Route path="/workspace/:tenantId" element={<AccountWorkspace account={account} onSignOut={signOut} />} />
        <Route path="/staff-account" element={<AccountWorkspace account={account} onSignOut={signOut} />} />
        <Route path="/login" element={signedIn ? <Navigate to="/dashboard" replace /> : <LoginPage onSignIn={signIn} />} />
        <Route path="/forgot-password" element={<PasswordRecoveryPage key="forgot" />} />
        <Route path="/reset-password" element={<PasswordRecoveryPage key="reset" />} />
        <Route path="/" element={<Navigate to={signedIn ? '/dashboard' : account ? accountHome : '/login'} replace />} />
        <Route path="/onboarding/register" element={<CustomerOnboardingPage registration />} />
        <Route path="/onboarding/invitation/:inviteId" element={<CustomerOnboardingPage registration />} />
        <Route path="/onboarding/application/:applicationId" element={<CustomerOnboardingPage />} />
        <Route path="/onboarding/help" element={<CustomerOnboardingPage help />} />
        <Route path="/onboarding/:tenantId" element={<TenantOnboardingPage account={account} />} />
        <Route element={account?.tenantId ? <FoundationPage denied account={account} /> : signedIn ? <AdminLayout onSignOut={signOut} account={account} /> : <Navigate to="/login" replace />}>
          <Route element={<WorkspaceAccess account={account} />}>
            {workspaceRoutes.map(([path, element]) => <Route key={path} path={path} element={path === '/operations/settings' ? <FoundationPage item={settings} account={account} /> : element} />)}
          </Route>
          <Route path="/unauthorized" element={<FoundationPage denied account={account} />} />
          <Route path="*" element={<FoundationPage missing account={account} />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
