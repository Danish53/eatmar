import { randomUUID } from 'node:crypto'

export function companyTree(tenant, tenants, visited = new Set(), type = 'Parent company') {
  visited.add(tenant.id)

  function buildUnits(parentId = null) {
    return tenant.structure.filter((unit) => (unit.parentId ?? null) === parentId).flatMap((unit, index) => {
      if (unit.tenantId || unit.tin) {
        const child = tenants.find((candidate) => unit.tenantId ? candidate.id === unit.tenantId : candidate.tin === unit.tin)
        return child && !visited.has(child.id) ? [companyTree(child, tenants, visited, unit.type)] : []
      }

      return [{
        id: unit.id ?? tenant.id + ':' + index, type: unit.type, name: unit.name,
        participant: unit.type === 'Location' ? null : tenant.participant,
        inherited: unit.type !== 'Location', status: unit.status ?? 'Active',
        invoices: unit.invoices ?? 0, children: unit.id ? buildUnits(unit.id) : [],
      }]
    })
  }

  return {
    id: tenant.id, tenantId: tenant.id, type, name: tenant.name, participant: tenant.participant,
    status: tenant.status, invoices: tenant.invoices, children: buildUnits(),
  }
}

export function addUnit(tenant, data) {
  const { type, name, parentId } = data
  if (tenant.status === 'Archived') throw new Error('Archived companies cannot be edited.')
  if (!['Branch', 'Location', 'Sub-tenant'].includes(type) || typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
    throw new Error('Enter a unit name of up to 120 characters.')
  }
  if (parentId && (type !== 'Location' || !tenant.structure.some((unit) =>
    unit.id === parentId && ['Branch', 'Sub-tenant'].includes(unit.type) && !unit.tenantId && !unit.tin))) {
    throw new Error('Choose a branch or group unit in this company.')
  }
  const unit = { id: randomUUID(), type, name: name.trim(), parentId: parentId || null, status: 'Active', invoices: 0 }
  tenant.structure.push(unit)
  return unit
}

export function deactivateLocation(tenant, id) {
  if (tenant.status === 'Archived') throw new Error('Archived companies cannot be edited.')
  const location = tenant.structure.find((unit) => unit.id === id && unit.type === 'Location')
  if (!location) throw new Error('Location not found in this company.')
  location.status = 'Inactive'
  return location
}

export function seedCompanyStructure(tenants) {
  tenants[0].structure = [
    { id: 'demo-branch', type: 'Branch', name: 'Dubai branch', invoices: 7 },
    { id: 'demo-warehouse', type: 'Location', name: 'Dubai warehouse', parentId: 'demo-branch', invoices: 3 },
    { id: 'demo-location', type: 'Location', name: 'Head office', invoices: 5 },
    { id: 'demo-group-unit', type: 'Sub-tenant', name: 'Wholesale division', invoices: 4 },
    { id: 'demo-subsidiary', type: 'Subsidiary', tenantId: tenants[4].id },
  ]
}
