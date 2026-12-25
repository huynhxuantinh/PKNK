import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { PatientInvoice } from '../types/api'
import { InvoiceReceipt } from './InvoiceReceipt'
import { dongWords } from './dongWords'

const invoice: PatientInvoice = {
  id_invoice: 1, invoice_number: 'INV-001', appointment_code: 'APT-001',
  branch_name: 'Cầu Kiệu', currency: 'VND', status: 'ISSUED',
  subtotal: '550000', discount: '50000', total: '500000.00',
  lines: [{ description: 'Cạo vôi răng', quantity: 1, unit_price: '550000', line_total: '550000' }],
  payments: [], issued_at: null, paid_at: null,
}
const render = (updates: Partial<PatientInvoice>) => renderToStaticMarkup(<InvoiceReceipt invoice={{...invoice,...updates}} />)
const cash = { method: 'CASH', amount: '500000', status: 'POSTED', posted_at: '2026-01-01' } as const
it('shows the balance without claiming payment', () => {
  const html = render({})
  expect(html).toContain('Chưa thanh toán')
  expect(html).toContain('Năm trăm nghìn đồng')
  expect(html).not.toContain('Đã thu')
})
it('shows cash change only when recorded', () => {
  const html = render({status:'PAID', payments:[{...cash,cash_received:'600000'}]})
  expect(html).toContain('100.000 ₫')
  expect(render({status:'PAID',payments:[cash]})).not.toContain('Tiền thừa')
})
it('distinguishes PayOS from cash', () => {
  const html = render({status:'PAID',payments:[{...cash,method:'BANK_TRANSFER',source:'PAYOS'}]})
  expect(html).toContain('Chuyển khoản PayOS')
  expect(html).not.toContain('Khách đưa')
})
it('reads amounts across groups', () => {
  expect(dongWords('0')).toBe('Không đồng')
  expect(dongWords('1000021')).toBe('Một triệu không trăm hai mươi mốt đồng')
  expect(dongWords('1015')).toBe('Một nghìn không trăm mười lăm đồng')
})
