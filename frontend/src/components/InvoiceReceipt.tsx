import { useRef } from 'react'
import type { ManagedInvoice } from '../api/management'
import type { PatientInvoice } from '../types/api'
import { dongWords } from './dongWords'
import './InvoiceReceipt.css'

const money = (n: string | number) => Number(n).toLocaleString('vi-VN') + ' ₫'
const date = (s: string) => new Date(s).toLocaleString('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
})
const labels = { DRAFT: 'Bản nháp', ISSUED: 'Chưa thanh toán', PAID: 'Đã thanh toán', VOID: 'Đã hủy' }

export function InvoiceReceipt({ invoice: inv }: { invoice: PatientInvoice | ManagedInvoice }) {
  const paper = useRef<HTMLElement>(null)
  const info = inv.receipt
  const paid = inv.status === 'PAID'
  const branch = info?.branch_name ?? ('branch_name' in inv ? inv.branch_name : '')
  const patient = info?.patient_name ?? ('patient_name' in inv ? inv.patient_name : '')
  const fields = [
    ['Bệnh nhân', patient], ['Điện thoại', info?.patient_phone],
    ['Nha sĩ', info?.dentist_name], ['Ngày khám', info?.exam_at && date(info.exam_at)],
    ['Người lập', info?.created_by_name], ['Phát hành', inv.issued_at && date(inv.issued_at)],
    ['Mã lịch hẹn', inv.appointment_code], ['Thanh toán lúc', inv.paid_at && date(inv.paid_at)],
  ]
  function printReceipt() {
    if (!paper.current) return
    const copy = paper.current.cloneNode(true) as HTMLElement
    copy.classList.add('dv-print')
    document.body.append(copy)
    try { window.print() } finally { copy.remove() }
  }
  return <div className="dv-invoice">
    <article ref={paper} className="dv-receipt">
      <div className="dv-brand">
        <img src="/branding/dentavie-logo-horizontal-color.png" alt="DentaVie" />
        <div><strong>{branch}</strong><br/>{info?.branch_address}
          {info?.branch_phone && <div>ĐT {info.branch_phone}</div>}
        </div>
      </div>
      <div className="dv-heading">
        <strong>{paid ? 'Phiếu thu' : 'Hóa đơn dịch vụ'}</strong>
        <b data-state={inv.status}>{labels[inv.status]}</b>
      </div>
      <div className="dv-number">{inv.invoice_number}</div>
      <div className="dv-fields">{fields.map(([key, value]) => value &&
        <div key={key}><span>{key}</span>{value}</div>)}</div>
      <div className="dv-lines"><table>
        <thead><tr><th>STT</th><th>Dịch vụ</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
        <tbody>{inv.lines.map((line,i) => <tr key={i}>
          <td>{i+1}</td><td>{line.description}</td><td>{line.quantity}</td>
          <td>{money(line.unit_price)}</td><td>{money(line.line_total)}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="dv-sums">
        <div>Tạm tính <span>{money(inv.subtotal)}</span></div>
        <div>Giảm giá <span>{money(inv.discount)}</span></div>
        <div className="dv-total">{paid ? 'Đã thu' : 'Tổng cộng'} <span>{money(inv.total)}</span></div>
        <em>{dongWords(inv.total)}</em>
      </div>
      {inv.payments.filter(p => p.status === 'POSTED').map((p,i) =>
        <div className="dv-sums" key={i}>
          <div>{p.source === 'PAYOS' ? 'Chuyển khoản PayOS' : p.method === 'CASH' ? 'Tiền mặt' : p.method === 'CARD' ? 'Thẻ' : 'Chuyển khoản'} <span>{money(p.amount)}</span></div>
          {p.method === 'CASH' && p.cash_received != null && <>
            <div>Khách đưa <span>{money(p.cash_received)}</span></div>
            <div>Tiền thừa <span>{money(Number(p.cash_received) - Number(p.amount))}</span></div>
          </>}
        </div>)}
      {inv.status === 'VOID' && <p>Phiếu đã hủy, không có giá trị thanh toán.</p>}
    </article>
    <button type="button" className="dv-print-button" onClick={printReceipt}>In / Lưu PDF</button>
  </div>
}
