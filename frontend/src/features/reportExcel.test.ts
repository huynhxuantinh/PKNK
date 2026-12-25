import { expect, it } from 'vitest'
import { reportSheets } from './reportExcel'
import type { RevenueReport } from '../api/organization'

const range = { name: 'Cầu Kiệu', from: '2026-11-01', to: '2026-11-30' }
const revenue: RevenueReport = {
  scope: 'ORGANIZATION', date_from: range.from, date_to: range.to,
  timezone: 'Asia/Ho_Chi_Minh', currency: 'VND', interval: 'DAY',
  total_revenue: '550000.00', paid_invoice_count: 1, by_branch: [], by_period: [],
  by_service: [{ service_id: 1, service_name: '=1+2', service_code: '001', revenue: '550000.00', paid_invoice_count: 1 }],
}

it('keeps service codes and labels literal and exports money as a number', () => {
  const sheets = reportSheets({ ...range, revenue })
  expect(sheets[0].data[1][1]).toBe('2026-11-01 – 2026-11-30')
  expect(sheets[2].data[3]).toEqual(['=1+2', '001', 1, expect.objectContaining({ value: 550000 })])
  expect(sheets.map(s => s.sheet)).toEqual(['Tổng quan', 'Doanh thu theo kỳ', 'Dịch vụ', 'Chi nhánh'])
})

it('exports zero totals and empty detail tables without synthetic rows', () => {
  const sheets = reportSheets({ ...range, revenue: {
    ...revenue, by_service: [], paid_invoice_count: 0, total_revenue: '0.00',
  } })
  expect(sheets[0].data[3][1]).toMatchObject({ value: 0 })
  expect(sheets[2].data).toHaveLength(3)
})
