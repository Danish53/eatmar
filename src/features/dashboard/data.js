import { Building2, Landmark, Users } from 'lucide-react'

export const invoiceCounts = [
  { status: 'Sent', today: 412, month: 8642 },
  { status: 'Received', today: 186, month: 3846 },
  { status: 'Delivered', today: 391, month: 8312 },
  { status: 'Rejected', today: 12, month: 142 },
]

export function formatCount(value) {
  return value.toLocaleString('en-US')
}

export const metrics = [
  { id: 'tenants', label: 'Tenants', icon: Building2, tone: 'purple', total: 128, context: 'total tenants', items: [['Active', 112], ['Onboarding', 11], ['Suspended', 5]] },
  { id: 'fta', label: 'FTA reporting', icon: Landmark, tone: 'green', total: 8136, context: 'reported this month', items: [['Pending', 145], ['Failed', 31]], warning: { count: 176, label: 'Delivered, awaiting FTA reporting' } },
  { id: 'users', label: 'Users', icon: Users, tone: 'amber', total: 486, context: 'total users', items: [['Platform staff', 18], ['Tenant users', 468], ['MFA off', 24]] },
]

export const alerts = [
  { section: 'fta', filter: 'Failed', priority: 'Critical', title: 'FTA reporting failures', detail: '31 failed reports in the queue' },
  { section: 'health', filter: 'Degraded', priority: 'High', title: 'Peppol service degraded', detail: 'Outbound delivery is delayed' },
  { section: 'certificates', filter: 'Expiring', priority: 'High', title: 'Certificate expires within 30 days', detail: 'Peppol signing certificate expires in 12 days' },
  { section: 'invoices', filter: 'Processing', priority: 'Medium', title: 'Invoices stuck in processing', detail: '14 invoices processing for over 2 hours' },
  { section: 'tenants', filter: 'In Onboarding', overdue: true, priority: 'Medium', title: 'Tenant onboarding overdue', detail: '3 tenants in onboarding for over 7 days' },
]

export const quotas = [
  ['Al Noor Trading', 'Growth', 94],
  ['Gulf Horizon LLC', 'Free', 88],
  ['Emirates Supply Co.', 'Growth', 82],
]

export const ticketCounts = [['Urgent', 2], ['High', 4], ['Normal', 8]]

