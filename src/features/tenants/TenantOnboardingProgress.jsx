import { Check, Circle, CircleDot } from 'lucide-react'
import TenantPill from './TenantPill.jsx'

export default function TenantOnboardingProgress({ tenant, grant, plan }) {
  const approved = ['Active', 'Suspended'].includes(tenant.status) || tenant.approvedAt
  const granted = Boolean(grant?.id ?? grant?.grant_id)
  const accepted = granted || Boolean(tenant.invitation?.acceptedAt || tenant.onboarding?.acceptedAt)
  const invited = accepted || Boolean(tenant.invitation || tenant.inviteExpiresAt || tenant.status === 'Invited')
  const steps = [
    ['Invite sent', invited], ['User accepted', accepted], ['EmaraTax appointment + Grant', granted],
    ['Super Admin approval', approved && granted], ['Active with plan', approved && granted && plan && grant.status === 'Active'],
  ]
  const current = steps.findIndex(([, done]) => !done)
  return <section className="panel tenant-record-content">
    <h3>Onboarding</h3>
    <ol className="tenant-onboarding-timeline">{steps.map(([label, done], index) => {
      const status = done ? 'Done' : current === index ? 'Current' : 'Not started'
      const Icon = done ? Check : current === index ? CircleDot : Circle
      return <li key={label} data-step={status}>
      <Icon size={16} aria-hidden="true" /><strong>{label}</strong><TenantPill value={status} />
      {index === 2 && !granted && <small>Waiting — no Grant recorded</small>}
    </li>})}</ol>
  </section>
}

