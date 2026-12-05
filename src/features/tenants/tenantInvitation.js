import { useEffect, useState } from 'react'
import { inviteDuration, platformDefaults } from '../users/platformSettingsModel.js'

export const resendCooldown = 15 * 60_000
export const resendWaitMessage = 'Wait 15 minutes before resending'
export const inviteValidity = policy => inviteDuration(policy?.security?.inviteHours ? policy : platformDefaults)
export const tenantDisplayId = row => row.tenantNumber ?? row.tenantCode ?? row.tenantId ?? row.id ?? '—'

export function invitationWindow(row, now = Date.now()) {
  const sent = Date.parse(row.invitation?.sentAt ?? row.inviteSentAt ?? row.joinedAt)
  const expires = Date.parse(row.invitation?.expiresAt ?? row.inviteExpiresAt ?? row.inviteExpires)
  const expired = Number.isFinite(expires) ? expires <= now : (row.invitationStatus ?? row.inviteStatus) === 'Expired'
  const minutes = Math.max(0, Math.ceil((expires - now) / 60_000))
  const time = Number.isFinite(minutes) ? [Math.floor(minutes / 60) ? Math.floor(minutes / 60) + 'h' : '', minutes % 60 ? minutes % 60 + 'm' : ''].filter(Boolean).join(' ') : ''
  const cooling = now - Date.parse(row.invitation?.lastResentAt ?? row.inviteLastResentAt) < resendCooldown
  const revoked = (row.invitation?.status ?? row.invitationStatus ?? row.inviteStatus) === 'Revoked'
  return { sent, expires, expired, revoked, replaceable: expired || revoked, cooling, time }
}

export function isProspect(row) {
  return row.status === 'Invited' && !row.grant && !row.grantStatus && !row.legalEntityId && !row.tin && !row.trn && !(row.participantId ?? row.participant)
    && !row.invoiceRecords?.length && !row.invoices && !row.invoicesThisMonth && !row.quotaUsed
}

export function inviteStatusText(invite) {
  return invite.revoked ? 'Invite revoked' : invite.expired ? 'Invite expired' : 'Invite sent' + (invite.time ? ' — expires in ' + invite.time : '')
}

export function useInviteClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

