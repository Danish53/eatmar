import { groupTrnOf, vatTrnOf } from './taxGroup.js'

export function TrnValue({ tenant }) {
  const trn = vatTrnOf(tenant)
  if (!trn) return '—'
  return <>{trn}{groupTrnOf(tenant) && <small className="tenant-trn-label">Group TRN</small>}</>
}

// TRN on the first line, the tenant's own TIN directly below it.
export function TaxIdentity({ tenant }) {
  const trn = vatTrnOf(tenant)
  if (!trn && !tenant.tin) return '—'
  return <span className="tenant-tax-identity"><span>{trn || '—'}</span>{groupTrnOf(tenant) && <small className="tenant-trn-label">Group TRN</small>}
    <span className="tenant-tin"><small>TIN</small> {tenant.tin || '—'}</span></span>
}

export function TaxGroupCell({ tenant }) {
  if (!groupTrnOf(tenant)) return <span className="tenant-group-answer">Individual</span>
  const representative = tenant.vatGroup.representativeId === tenant.id
  return <span className="tenant-group-cell"><span className="tenant-group-answer yes">Group</span>
    <span className={'tenant-group-role' + (representative ? ' representative' : '')}>{representative ? 'Representative' : 'Member'}</span></span>
}
