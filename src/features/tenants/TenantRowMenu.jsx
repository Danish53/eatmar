import { useId } from 'react'
import { EllipsisVertical } from 'lucide-react'
import { Link } from 'react-router-dom'
import { companyName } from './tenantDirectoryModel.js'

export function TenantRowMenu({ row, href, state, targets = [], onStatus }) {
  const id = useId()
  const actions = []
  if (targets.length && onStatus) {
    if (row.status === 'Pending Approval' && targets.includes('Active')) actions.push(['Approve', () => onStatus('Active')])
    actions.push(['Change Status', () => onStatus()])
    if (['Active', 'Pending Approval'].includes(row.status) && targets.includes('Suspended')) actions.push(['Suspend', () => onStatus('Suspended')])
    if (row.status === 'Suspended' && targets.includes('Active')) actions.push(['Reactivate', () => onStatus('Active')])
  }

  function position(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const menu = document.getElementById(id)
    const height = (actions.length + 1) * 34 + 10
    menu.style.setProperty('--menu-top', Math.max(4, rect.bottom + height > innerHeight ? rect.top - height - 4 : rect.bottom + 4) + 'px')
    menu.style.setProperty('--menu-right', Math.max(6, innerWidth - rect.right) + 'px')
  }
  function hide() { document.getElementById(id)?.hidePopover() }

  return <div className="tenant-invite-actions">
    <button type="button" className="tenant-row-menu-button" aria-label={'More actions for ' + companyName(row)} popoverTarget={id} onClick={position}>
      <EllipsisVertical size={16} aria-hidden="true" />
    </button>
    <div id={id} popover="auto" className="tenant-row-menu phase-tenant-menu">
      <Link to={href} state={state} onClick={hide}>View</Link>
      {actions.map(([label, action]) => <button type="button" key={label} onClick={() => { hide(); action() }}>{label}</button>)}
    </div>
  </div>
}
