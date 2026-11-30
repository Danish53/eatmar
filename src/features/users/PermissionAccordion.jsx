import { useEffect, useId, useRef, useState } from 'react'
import { Building2, ChevronDown, ClipboardList, FileText, LayoutDashboard, Network, Plug, Receipt, Search, Settings, ShieldCheck, ShoppingBag, Truck, Users, Wallet } from 'lucide-react'
import { allPermissions, permissionGroups } from './rolePreviewData.js'

const modules = {
  Dashboard: [LayoutDashboard, 'Access the platform overview.'],
  'Tenant Management': [Building2, 'Manage tenant records and account status.'],
  Invoices: [FileText, 'Control invoice access, processing and exports.'],
  Users: [Users, 'Manage user accounts and invitations.'],
  Customers: [ShoppingBag, 'Access and maintain customer records.'],
  Suppliers: [Truck, 'Access and maintain supplier records.'],
  'VAT & Tax': [Receipt, 'Review, prepare and approve tax information.'],
  'Peppol & SMP': [Network, 'Review network activity and registration.'],
  Integrations: [Plug, 'Access and configure connected systems.'],
  Reports: [ClipboardList, 'View and export reporting data.'],
  'Billing & Subscription': [Wallet, 'Review billing and manage subscriptions.'],
  Settings: [Settings, 'Review and update application settings.'],
  'Audit Logs': [ShieldCheck, 'Review and export audit records.'],
}

const labels = {
  'dashboard:view': 'View dashboard',
  'tenants:change-status': 'Suspend tenants',
  'tenants:view': 'View tenant management',
  'tenants:approve': 'Approve tenants',
  'tenants:edit': 'Edit tenants',
  'tenants:update': 'Edit tenants',
  'tenants:suspend': 'Suspend tenants',
  'invoices:view-received': 'View received invoices',
  'invoices:send': 'Send invoices',
  'invoices:cancel': 'Cancel invoices',
  'users:invite': 'Invite users',
  'peppol:manage-registration': 'Manage Peppol registration',
}

const notes = {
  'invoices:view-received': 'Open invoices received from suppliers.',
  'invoices:approve': 'Approve invoices before they are sent.',
  'invoices:cancel': 'Cancel eligible invoices.',
  'users:invite': 'Send account setup invitations.',
  'audit:export': 'Download audit records for review.',
}

export function permissionLabel(code, moduleName) {
  const action = code.split(':')[1]
  return labels[code] ?? action[0].toUpperCase() + action.slice(1) + ' ' + moduleName.toLowerCase()
}

function PermissionModule({ group, visible, selected, onChange, initiallyOpen }) {
  const contentId = useId()
  const [open, setOpen] = useState(initiallyOpen)
  const box = useRef(null)
  const count = group.codes.filter((code) => selected.includes(code)).length
  const total = group.codes.length
  const [Icon, description] = modules[group.name] ?? [ShieldCheck, '']
  useEffect(() => {
    if (box.current) box.current.indeterminate = count > 0 && count < total
  }, [count, total])

  return <section className="permission-module" data-open={open} data-selected={count > 0}>
    <div className="permission-module-header">
      {onChange && <label className="permission-module-select">
        <input ref={box} type="checkbox" aria-label={'Select all permissions in ' + group.name} checked={count === total} onChange={(event) => onChange(group.codes, event.target.checked)} />
      </label>}
      <button className="permission-module-toggle" type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen((value) => !value)}>
        <span className="permission-module-icon"><Icon size={17} aria-hidden="true" /></span>
        <span className="permission-module-title"><strong>{group.name}</strong><small>{description}</small></span>
        <span className="permission-module-count">{count} of {total}<span> selected</span></span>
        <ChevronDown className="permission-module-arrow" size={16} aria-hidden="true" />
      </button>
    </div>
    <div id={contentId} className="permission-module-body" inert={!open} aria-hidden={!open}>
      <div className="permission-module-clip">
        <div className="permission-module-options">
          {visible.map((code) => {
            const text = <span className="permission-option-text"><strong>{group.labels?.[code] ?? permissionLabel(code, group.name)}</strong>{notes[code] && <small>{notes[code]}</small>}</span>
            return onChange ? <label key={code} className="permission-option">
              {text}<input type="checkbox" checked={selected.includes(code)} onChange={(event) => onChange([code], event.target.checked)} />
            </label> : <div key={code} className="permission-option">{text}<input type="checkbox" checked={selected.includes(code)} disabled aria-label={group.labels?.[code] ?? permissionLabel(code, group.name)} /></div>
          })}
        </div>
      </div>
    </div>
  </section>
}

export default function PermissionAccordion({ selected, onChange, catalog }) {
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const chosen = new Set(selected)
  const available = catalog ? catalog.map(({ name, items }) => ({ name, codes: items.map(([code]) => code), labels: Object.fromEntries(items) })) : permissionGroups
  const codes = catalog ? available.flatMap(({ codes }) => codes) : allPermissions
  const groups = available.map((group) => ({
    group,
    visible: group.codes.filter((code) => (!search || [group.name, code, group.labels?.[code] ?? permissionLabel(code, group.name), notes[code]].some((value) => value?.toLowerCase().includes(search)))),
  })).filter(({ visible }) => visible.length)
  const selectedCount = codes.filter((code) => chosen.has(code)).length

  return <div className="permission-accordion">
    <div className="permission-toolbar">
      <label className="preview-role-search permission-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search permissions" placeholder="Search permissions or modules" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {onChange && <div className="tenant-actions">
        <button type="button" className="tenant-secondary" disabled={selectedCount === codes.length} onClick={() => onChange(codes, true)}>Select All</button>
        <button type="button" className="tenant-secondary" disabled={selectedCount === 0} onClick={() => onChange(codes, false)}>Deselect All</button>
      </div>}
    </div>
    <p className="permission-selection-count" aria-live="polite"><strong>{selectedCount} of {codes.length}</strong> permissions selected</p>
    {!groups.length && <p className="tenant-muted">{search ? 'No permissions match your search.' : 'This role has no permissions.'}</p>}
    {groups.map(({ group, visible }) => <PermissionModule key={group.name + ':' + search} group={group} visible={visible} selected={selected} onChange={onChange} initiallyOpen={Boolean(search)} />)}
  </div>
}
