import { formatTenantDate } from './model.js'

export function registrationFacts(tenant) {
  const peppol = tenant?.peppol
  const smp = tenant?.smp
  const publication = smp?.publicationStatus ?? smp?.status
  const publicationConfirmed = typeof publication === 'string' && publication.trim().toLowerCase() === 'published'
  const registration = peppol?.status
  const status = typeof registration === 'string' && registration.trim().toLowerCase() === 'registered' && !publicationConfirmed
    ? 'Awaiting confirmed SMP publication'
    : registration ?? 'Not confirmed'
  const updated = peppol?.updatedAt ?? smp?.updatedAt ?? peppol?.registeredAt ?? smp?.registeredAt
  const types = peppol?.documentTypes ?? smp?.documentTypes
  const endpoint = peppol?.endpoint ?? smp?.endpoint
  const environment = peppol?.environment ?? smp?.environment

  return [
    ['Peppol registration', status],
    ['SMP registration', smp?.registrationStatus ?? 'Not confirmed'],
    ['SMP publication', publication ?? 'Not confirmed'],
    ...(updated ? [['Last registration update', formatTenantDate(updated)]] : []),
    ...(environment ? [['Environment / network', environment]] : []),
    ...(endpoint ? [['Endpoint', endpoint]] : []),
    ...(Array.isArray(types) && types.length ? [['Supported document types', types.join(', ')]] : []),
  ]
}

export default function RegistrationSummary({ tenant, participant, participantConfirmed }) {
  const facts = registrationFacts(tenant)
  const participantId = participant ?? tenant?.participant
  if (participantId) facts.unshift(['Participant ID', participantId])
  if (participantConfirmed !== undefined) {
    facts.push(['Participant ID confirmation', participantConfirmed ? 'Confirmed by administrator' : 'Not confirmed'])
  }
  const errors = new Set([tenant?.peppol?.error, tenant?.peppol?.failureReason, tenant?.smp?.error, tenant?.smp?.failureReason]
    .filter((message) => typeof message === 'string' && message.trim()))
  return <>
    <dl className="tenant-facts onboarding-facts">
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {[...errors].map((message) => <p className="form-error" key={message}>Registration issue: {message}</p>)}
  </>
}
