import { quotas } from '../dashboard/data.js'

export const records = {
  invoices: { columns: ['Invoice', 'Direction', 'Delivery status', 'FTA reporting status'], filterIndex: 2, rows: [
    ['INV-10482', 'Sent', 'Delivered', 'Reported'],
    ['INV-10481', 'Sent', 'Delivered', 'Failed'],
    ['INV-10480', 'Received', 'Delivered', 'Pending'],
    ['INV-10479', 'Sent', 'Processing', 'Pending'],
    ['INV-10478', 'Sent', 'Rejected', 'Not submitted'],
  ] },
  fta: { columns: ['Invoice', 'Delivery status', 'FTA reporting status'], rows: [
    ['INV-10482', 'Delivered', 'Reported'],
    ['INV-10481', 'Delivered', 'Failed'],
    ['INV-10480', 'Delivered', 'Pending'],
  ] },
  users: { columns: ['User', 'Scope', 'MFA'], rows: [
    ['Platform operator', 'Platform', 'Enabled'],
    ['Tenant administrator', 'Al Noor Trading', 'Enabled'],
    ['Billing operator', 'Gulf Horizon LLC', 'Off'],
  ] },
  quota: { columns: ['Tenant', 'Plan', 'Quota used'], rows: quotas.map(([name, plan, usage]) => [name, plan, usage + '%']) },
  certificates: { columns: ['Certificate', 'Days to expiry', 'Status'], rows: [
    ['Peppol signing certificate', '12', 'Expiring'],
    ['Sandbox signing certificate', '140', 'Active'],
  ] },
  health: { columns: ['Service', 'Component', 'Status'], rows: [
    ['Peppol', 'Outbound delivery', 'Degraded'],
    ['FTA gateway', 'Tax reporting', 'Operational'],
  ] },
  support: { columns: ['Ticket', 'Subject', 'Priority'], rows: [
    ['SUP-082', 'Delivery queue delay', 'Urgent'],
    ['SUP-081', 'Participant registration review', 'High'],
    ['SUP-080', 'Quota usage question', 'Normal'],
  ] },
}

