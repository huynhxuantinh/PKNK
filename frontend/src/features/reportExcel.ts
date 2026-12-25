import type { Row } from 'write-excel-file/browser'
import type { AppointmentReport, ChairUtilizationReport, RevenueReport } from '../api/organization'

export type BranchReports = {
  revenue: RevenueReport
  appointments: AppointmentReport
  chairs: ChairUtilizationReport
}

export type ReportInput = {
  name: string
  from: string
  to: string
} & (Pick<BranchReports, 'revenue'> | Pick<BranchReports, 'appointments' | 'chairs'> | BranchReports)

const amount = (value: string) => ({ value: Number(value), format: '#,##0" ₫"' })
const rate = (value: string) => ({ value: Number(value) / 100, format: '0.00%' })
const heading = (value: string) => ({
  value, fontWeight: 'bold' as const, backgroundColor: '#075978', color: '#FFFFFF',
})

export function reportSheets(input: ReportInput) {
  function table(sheet: string, headers: string[], rows: Row[]) {
    const data: Row[] = [
      [heading('DentaVie · ' + sheet), input.name],
      ['Kỳ báo cáo', input.from + ' – ' + input.to],
      headers.map(heading),
      ...rows,
    ]
    return {
      sheet, data, stickyRowsCount: 3,
      columns: headers.map((label, i) => ({ width: i === 0 ? 40 : i === 1 ? 36 : Math.max(20, label.length + 5) })),
    }
  }
  const summary: Row[] = []
  const sheets = []
  if ('revenue' in input) {
    const r = input.revenue
    summary.push(['Doanh thu', amount(r.total_revenue)], ['Hóa đơn đã thanh toán', r.paid_invoice_count])
    const columns = ['Số hóa đơn', 'Doanh thu']
    sheets.push(
      table('Doanh thu theo kỳ', [r.interval === 'MONTH' ? 'Tháng bắt đầu ngày' : 'Ngày', ...columns],
        r.by_period.map(p => [p.period_start, p.paid_invoice_count, amount(p.revenue)])),
      table('Dịch vụ', ['Tên dịch vụ', 'Mã dịch vụ', ...columns],
        r.by_service.map(s => [s.service_name, s.service_code, s.paid_invoice_count, amount(s.revenue)])),
    )
    if (r.scope === 'ORGANIZATION') sheets.push(table('Chi nhánh', ['Tên chi nhánh', ...columns],
      r.by_branch.map(b => [b.branch_name, b.paid_invoice_count, amount(b.revenue)])))
  }
  if ('appointments' in input) {
    const { appointments: a, chairs: c } = input
    summary.push(['Tổng lịch hẹn', a.total_appointments], ['Hoàn tất', a.completed_count],
      ['Đã hủy', a.cancelled_count], ['Tỷ lệ hủy', rate(a.cancellation_rate_percent)],
      ['Không đến', a.no_show_count], ['Tỷ lệ không đến', rate(a.no_show_rate_percent)],
      ['Ghế đang hoạt động', c.current_active_chair_count], ['Phút khả dụng', c.available_minutes],
      ['Phút sử dụng', c.occupied_minutes], ['Công suất ghế ước tính', rate(c.utilization_rate_percent)])
    sheets.push(
      table('Lịch hẹn', ['Chi nhánh', 'Tổng lịch', 'Hoàn tất', 'Đã hủy', 'Tỷ lệ hủy', 'Không đến', 'Tỷ lệ không đến'],
        a.by_branch.map(b => [b.branch_name, b.total_appointments, b.completed_count, b.cancelled_count,
          rate(b.cancellation_rate_percent), b.no_show_count, rate(b.no_show_rate_percent)])),
      table('Công suất ghế', ['Chi nhánh', 'Số ghế', 'Đang hoạt động', 'Ngày mở cửa', 'Phút khả dụng', 'Phút sử dụng', 'Công suất ước tính'],
        c.by_branch.map(b => [b.branch_name, b.chair_count, b.current_active_chair_count, b.open_days,
          b.available_minutes, b.occupied_minutes, rate(b.utilization_rate_percent)])),
      table('Chi tiết ghế', ['Chi nhánh', 'Tên ghế', 'Mã ghế', 'Đang hoạt động', 'Phút khả dụng', 'Phút sử dụng', 'Công suất ước tính'],
        c.by_branch.flatMap(b => b.by_chair.map(g => [b.branch_name, g.chair_name, g.chair_code,
          g.is_active ? 'Có' : 'Không', g.available_minutes, g.occupied_minutes, rate(g.utilization_rate_percent)]))),
    )
  }
  return [table('Tổng quan', ['Chỉ tiêu', 'Giá trị'], summary), ...sheets]
}
