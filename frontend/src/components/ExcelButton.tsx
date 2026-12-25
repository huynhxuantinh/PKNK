import { useState } from 'react'
import { reportSheets, type ReportInput } from '../features/reportExcel'

export function ExcelButton({ input, className }: { input: ReportInput | null; className?: string }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function download() {
    if (!input || busy) return
    setBusy(true)
    setFailed(false)
    try {
      const { default: write } = await import('write-excel-file/browser')
      const kind = 'revenue' in input ? ('chairs' in input ? 'chi-nhanh' : 'tai-chinh') : 'van-hanh'
      await write(reportSheets(input)).toFile(`DentaVie-${kind}-${input.from}-${input.to}.xlsx`)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <>
    <button className={className} type="button" disabled={!input || busy} onClick={download}>
      {busy ? 'Đang xuất…' : 'Xuất Excel'}
    </button>
    {failed && <small role="alert">Không thể tạo tệp Excel. Vui lòng thử lại.</small>}
  </>
}
