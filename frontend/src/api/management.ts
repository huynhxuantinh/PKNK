import { apiRequest } from './client'
import type { Slot, TokenPair, User } from '../types/api'

export type ManagementAppointmentStatus =
  | 'HELD'
  | 'EXPIRED'
  | 'PENDING'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'

export interface ManagementAppointment {
  public_code: string
  branch_id: number
  service_name_snapshot: string
  patient_name: string
  patient_phone: string | null
  contact_name_snapshot: string | null
  contact_phone_snapshot: string | null
  contact_email_snapshot: string | null
  patient_note: string
  dentist_name: string
  dentist_id: number
  chair_name: string | null
  starts_at: string
  ends_at: string
  check_in_opens_at?: string
  no_show_opens_at?: string
  status: ManagementAppointmentStatus
  confirmed_at: string | null
  checked_in_at: string | null
  cancelled_at: string | null
  no_show_at: string | null
  cancel_reason: string | null
  rescheduled_from_code: string | null
}

export interface ManagedBranch {
  id_branch: number
  organization_id?: number
  name: string
  is_active: boolean
}
export interface ManagedMembership {
  id_membership: number
  user_id: number
  organization_id: number
  branch_id: number | null
  role: 'DENTIST' | 'BRANCH_ADMIN' | 'ORGANIZATION_ADMIN'
  is_active: boolean
}
export interface StaffInvitationPreview {
  email: string
  organization_name: string
  branch_name: string | null
  role: 'DENTIST' | 'BRANCH_ADMIN' | 'ORGANIZATION_ADMIN'
  invited_by_name: string
  expires_at: string
  has_account: boolean
}
export interface ManagedDentist { id_dentist: number; full_name: string; is_active: boolean }
export interface ManagedWorkShift { id_work_shift: number; branch_id: number; dentist_id: number; weekday: number; start_time: string; end_time: string; valid_from: string; valid_to: string | null; is_active: boolean }
export interface ManagedTimeOff { id_time_off: number; branch_id: number | null; dentist_id: number; starts_at: string; ends_at: string; reason: string; is_active: boolean }
export type ManagedInvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'VOID'
export interface ManagedInvoiceLine { id_invoice_line: number; service_id: number | null; service_code_snapshot: string; description: string; quantity: number; unit_price: string; line_total: string }
export interface ManagedInvoiceDraftLineInput { service?: number | null; description: string; quantity: number; unit_price: string }
export interface ManagedInvoiceDraftInput { discount: string; lines: ManagedInvoiceDraftLineInput[]; adjustment_reason: string }
export type ManagedPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD'
export interface ManagedInvoicePayment { cash_received?: string | null; id_payment: number; payment_number: string; method: ManagedPaymentMethod; amount: string; status: 'POSTED' | 'VOID'; external_reference: string; source: 'MANUAL' | 'PAYOS'; posted_at: string; voided_at: string | null; void_reason: string }
export interface ManagedPaymentInput { cash_received?: string; method: ManagedPaymentMethod; amount: string; external_reference: string; idempotency_key: string }
export interface ManagedPayosCheckout {
  order_code: number
  checkout_url: string
  qr_code: string
  status: 'PENDING' | 'SUCCEEDED' | 'CANCELLED' | 'NEEDS_REVIEW'
}
export interface ManagedPayosReviewTransaction {
  order_code: number
  invoice_id: number
  invoice_number: string
  patient_name: string
  amount: number
  status: 'NEEDS_REVIEW'
  payos_reference: string
  checkout_url: string
  created_at: string
  updated_at: string
}
export interface ManagedInvoice {
  receipt?: import('../types/api').InvoiceReceiptInfo
  id_invoice: number; invoice_number: string; appointment_code: string; branch_id: number
  patient_profile_id: number; patient_name: string; replacement_for_id: number | null
  status: ManagedInvoiceStatus; currency: 'VND'; subtotal: string; discount: string; total: string
  lines: ManagedInvoiceLine[]; payments: ManagedInvoicePayment[]; issued_at: string | null
  paid_at: string | null; voided_at: string | null; void_reason: string; created_at: string
}
export interface InvoiceReadyAppointment {
  appointment_code: string
  patient_name: string
  dentist_name: string
  completed_at: string
  estimated_total: string
  billing_basis: 'PERFORMED_SERVICES' | 'LEGACY_BOOKING_SNAPSHOT'
  performed_services: Array<{
    service_name: string
    quantity: number
    unit_price: string
    tooth_reference: string
  }>
}
export interface ManagedBranchDetail { id_branch: number; organization_id: number; code: string; name: string; is_active: boolean }
export interface ManagedOpeningHour { weekday: number; is_closed: boolean; open_time: string | null; close_time: string | null }
export interface ManagedChair { id_chair: number; branch_id: number; code: string; name: string; resource_type: 'CHAIR' | 'ROOM'; is_active: boolean }
export interface ManagedService { id_service: number; organization_id: number; code: string; name: string; description: string | null; standard_duration_minutes: number; buffer_minutes: number; standard_price: string; is_active: boolean }
export interface ManagedBranchService { id_branch_service: number; branch_id: number; service_id: number; service_name: string; price: string; duration_minutes: number | null; buffer_minutes: number | null; is_active: boolean }
export interface ManagedHoliday { id_holiday: number; organization_id: number; branch_id: number | null; holiday_date: string; name: string; is_closed: boolean }

interface ManagementAppointmentsResponse { data: ManagementAppointment[]; meta: { count: number } }

function nextHcmDate(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}

export function listBranchAppointments(
  branchId: number,
  date: string,
  status?: ManagementAppointmentStatus,
  dentistId?: number,
  days = 1,
  signal?: AbortSignal,
) {
  let endDate = date
  for (let index = 0; index < days; index += 1) endDate = nextHcmDate(endDate)
  const params = new URLSearchParams({ date_from: `${date}T00:00:00+07:00`, date_to: `${endDate}T00:00:00+07:00` })
  if (status) params.set('status', status)
  if (dentistId) params.set('dentist_id', String(dentistId))
  return apiRequest<ManagementAppointmentsResponse>(
    `/management/branches/${branchId}/appointments/?${params}`,
    { signal },
    { auth: true },
  )
}

export function listManagedOrganizationBranches(organizationId: number) {
  return apiRequest<{ data: ManagedBranch[] }>(`/management/organizations/${organizationId}/branches/`, {}, { auth: true })
}

export function acceptStaffInvitation(token: string) {
  return apiRequest<{ data: ManagedMembership }>(
    '/management/invitations/accept/',
    { method: 'POST', body: JSON.stringify({ token }) },
    { auth: true },
  )
}

export function previewStaffInvitation(token: string) {
  return apiRequest<{ data: StaffInvitationPreview }>(
    `/management/invitations/preview/?${new URLSearchParams({ token })}`,
  )
}

export function acceptNewStaffInvitation(input: {
  token: string
  full_name: string
  phone: string
  password: string
}) {
  return apiRequest<{
    data: { user: User; tokens: TokenPair; membership: ManagedMembership }
  }>(
    '/management/invitations/accept-new/',
    { method: 'POST', body: JSON.stringify(input) },
  )
}

function updateAppointment(publicCode: string, action: 'confirm' | 'check-in' | 'no-show') {
  return apiRequest<{ data: ManagementAppointment }>(`/management/appointments/${publicCode}/${action}/`, { method: 'POST' }, { auth: true })
}

export const confirmManagedAppointment = (code: string) => updateAppointment(code, 'confirm')
export const checkInManagedAppointment = (code: string) => updateAppointment(code, 'check-in')
export const getManagedAppointment = (code: string, signal?: AbortSignal) =>
  apiRequest<{ data: ManagementAppointment }>(
    `/management/appointments/${code}/`,
    { signal },
    { auth: true },
  )
export const markManagedAppointmentNoShow = (code: string, reason: string) =>
  apiRequest<{ data: ManagementAppointment }>(
    `/management/appointments/${code}/no-show/`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    { auth: true },
  )

export function cancelManagedAppointment(publicCode: string, reason: string) {
  return apiRequest<{ data: ManagementAppointment }>(`/management/appointments/${publicCode}/cancel/`, { method: 'POST', body: JSON.stringify({ reason }) }, { auth: true })
}

export function listManagedRescheduleSlots(publicCode: string, date: string, dentistId?: number) {
  const params = new URLSearchParams({ date })
  if (dentistId) params.set('dentist_id', String(dentistId))
  return apiRequest<{ data: Slot[] }>(`/management/appointments/${publicCode}/reschedule-slots/?${params}`, {}, { auth: true })
}

export function rescheduleManagedAppointment(publicCode: string, data: { starts_at: string; reason: string; idempotency_key: string; dentist_id?: number }) {
  return apiRequest<{ data: ManagementAppointment }>(`/management/appointments/${publicCode}/reschedule/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
}

export const listManagedWorkShifts = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedWorkShift[] }>(`/management/branches/${branchId}/work-shifts/`, { signal }, { auth: true })
export const listManagedBranchDentists = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedDentist[] }>(`/management/branches/${branchId}/dentists/`, { signal }, { auth: true })
export const createManagedWorkShift = (branchId: number, data: Omit<ManagedWorkShift, 'id_work_shift' | 'branch_id'>) => apiRequest<{ data: ManagedWorkShift }>(`/management/branches/${branchId}/work-shifts/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const patchManagedWorkShift = (id: number, data: Partial<ManagedWorkShift>) => apiRequest<{ data: ManagedWorkShift }>(`/management/work-shifts/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }, { auth: true })
export const listManagedTimeOffs = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedTimeOff[] }>(`/management/branches/${branchId}/time-offs/`, { signal }, { auth: true })
export const createManagedTimeOff = (branchId: number, data: Omit<ManagedTimeOff, 'id_time_off' | 'branch_id'> & { applies_to_all_branches?: boolean }) => apiRequest<{ data: ManagedTimeOff }>(`/management/branches/${branchId}/time-offs/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const patchManagedTimeOff = (id: number, data: Partial<ManagedTimeOff> & { applies_to_all_branches?: boolean }) => apiRequest<{ data: ManagedTimeOff }>(`/management/time-offs/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }, { auth: true })

type BranchReportResponses = {
  revenue: import('./organization').RevenueReport
  appointments: import('./organization').AppointmentReport
  'chair-utilization': import('./organization').ChairUtilizationReport
}

export const branchReport = <K extends keyof BranchReportResponses>(
  branchId: number,
  name: K,
  dateFrom: string,
  dateTo: string,
  signal?: AbortSignal,
) => apiRequest<{ data: BranchReportResponses[K] }>(
  `/management/branches/${branchId}/reports/${name}/?${new URLSearchParams({ date_from: dateFrom, date_to: dateTo, ...(name === 'revenue' ? { interval: 'DAY' } : {}) })}`,
  { signal },
  { auth: true },
)

interface ManagedInvoiceListParams {
  status?: ManagedInvoiceStatus
  appointmentCode?: string
  limit?: number
  offset?: number
}

export function listManagedInvoices(branchId: number, options: ManagedInvoiceListParams = {}, signal?: AbortSignal) {
  const query = new URLSearchParams()
  if (options.status) query.set('status', options.status)
  if (options.appointmentCode) query.set('appointment_code', options.appointmentCode)
  query.set('limit', String(options.limit ?? 20))
  query.set('offset', String(options.offset ?? 0))
  return apiRequest<{
    data: ManagedInvoice[]
    meta: { count: number; limit: number; offset: number }
  }>(`/management/branches/${branchId}/invoices/?${query}`, { signal }, { auth: true })
}
export const getManagedInvoice = (id: number, signal?: AbortSignal) => apiRequest<{ data: ManagedInvoice }>(`/management/invoices/${id}/`, { signal }, { auth: true })
export const updateManagedInvoiceDraft = (id: number, data: ManagedInvoiceDraftInput) => apiRequest<{ data: ManagedInvoice }>(`/management/invoices/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }, { auth: true })
export const createManagedInvoice = (branchId: number, appointmentCode: string, replacementForId?: number) => apiRequest<{ data: ManagedInvoice }>(`/management/branches/${branchId}/invoices/`, { method: 'POST', body: JSON.stringify({ appointment_code: appointmentCode, ...(replacementForId ? { replacement_for_id: replacementForId } : {}) }) }, { auth: true })
export function listInvoiceReadyAppointments(
  branchId: number,
  options: { dateFrom?: string; dateTo?: string; limit?: number; offset?: number } = {},
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({
    limit: String(options.limit ?? 20),
    offset: String(options.offset ?? 0),
  })
  if (options.dateFrom) query.set('date_from', options.dateFrom)
  if (options.dateTo) query.set('date_to', options.dateTo)
  return apiRequest<{
    data: InvoiceReadyAppointment[]
    meta: { count: number; limit: number; offset: number }
  }>(`/management/branches/${branchId}/invoice-ready-appointments/?${query}`, { signal }, { auth: true })
}
export const issueManagedInvoice = (id: number) => apiRequest<{ data: ManagedInvoice }>(`/management/invoices/${id}/issue/`, { method: 'POST' }, { auth: true })
export const voidManagedInvoice = (id: number, reason: string) => apiRequest<{ data: ManagedInvoice }>(`/management/invoices/${id}/void/`, { method: 'POST', body: JSON.stringify({ reason }) }, { auth: true })
export const postManagedPayment = (invoiceId: number, data: ManagedPaymentInput) => apiRequest<{ data: ManagedInvoicePayment }>(`/management/invoices/${invoiceId}/payments/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const createManagedPayosCheckout = (invoiceId: number) => apiRequest<{ data: ManagedPayosCheckout }>(`/management/invoices/${invoiceId}/payos-checkout/`, { method: 'POST' }, { auth: true })
export const listManagedPayosReviewTransactions = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedPayosReviewTransaction[] }>(`/management/branches/${branchId}/payos-review-transactions/`, { signal }, { auth: true })
export const resolveManagedPayosReviewTransaction = (orderCode: number, data: { action: 'CONFIRM_RECEIVED' | 'MARK_NOT_RECEIVED'; reason: string; received_amount?: number; payos_reference?: string }) => apiRequest<{ data: ManagedPayosReviewTransaction }>(`/management/payos-transactions/${orderCode}/resolve/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const voidManagedPayment = (paymentId: number, reason: string, cashRefundConfirmed: boolean) => apiRequest<{ data: ManagedInvoicePayment }>(`/management/payments/${paymentId}/void/`, { method: 'POST', body: JSON.stringify({ reason, cash_refund_confirmed: cashRefundConfirmed }) }, { auth: true })

export const getManagedBranch = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedBranchDetail }>(`/management/branches/${branchId}/`, { signal }, { auth: true })
export const listManagedOpeningHours = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedOpeningHour[] }>(`/management/branches/${branchId}/opening-hours/`, { signal }, { auth: true })
export const replaceManagedOpeningHours = (branchId: number, openingHours: ManagedOpeningHour[]) => apiRequest<{ data: ManagedOpeningHour[] }>(`/management/branches/${branchId}/opening-hours/`, { method: 'PUT', body: JSON.stringify({ opening_hours: openingHours }) }, { auth: true })
export const listManagedChairs = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedChair[] }>(`/management/branches/${branchId}/chairs/`, { signal }, { auth: true })
export const createManagedChair = (branchId: number, data: Omit<ManagedChair, 'id_chair' | 'branch_id'>) => apiRequest<{ data: ManagedChair }>(`/management/branches/${branchId}/chairs/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const patchManagedChair = (chairId: number, data: Partial<ManagedChair>) => apiRequest<{ data: ManagedChair }>(`/management/chairs/${chairId}/`, { method: 'PATCH', body: JSON.stringify(data) }, { auth: true })
export const listManagedOrganizationServices = (organizationId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedService[] }>(`/management/organizations/${organizationId}/services/`, { signal }, { auth: true })
export const listManagedBranchServices = (branchId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedBranchService[] }>(`/management/branches/${branchId}/services/`, { signal }, { auth: true })
export const createManagedBranchService = (branchId: number, data: Omit<ManagedBranchService, 'id_branch_service' | 'branch_id' | 'service_name'>) => apiRequest<{ data: ManagedBranchService }>(`/management/branches/${branchId}/services/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const patchManagedBranchService = (branchServiceId: number, data: Partial<ManagedBranchService>) => apiRequest<{ data: ManagedBranchService }>(`/management/branch-services/${branchServiceId}/`, { method: 'PATCH', body: JSON.stringify(data) }, { auth: true })
export const listManagedHolidays = (organizationId: number, signal?: AbortSignal) => apiRequest<{ data: ManagedHoliday[] }>(`/management/organizations/${organizationId}/holidays/`, { signal }, { auth: true })
export const createManagedHoliday = (organizationId: number, data: Omit<ManagedHoliday, 'id_holiday' | 'organization_id'>) => apiRequest<{ data: ManagedHoliday }>(`/management/organizations/${organizationId}/holidays/`, { method: 'POST', body: JSON.stringify(data) }, { auth: true })
export const patchManagedHoliday = (holidayId: number, data: Partial<ManagedHoliday>) => apiRequest<{ data: ManagedHoliday }>(`/management/holidays/${holidayId}/`, { method: 'PATCH', body: JSON.stringify(data) }, { auth: true })
export const deleteManagedHoliday = (holidayId: number) => apiRequest<void>(`/management/holidays/${holidayId}/`, { method: 'DELETE' }, { auth: true })
