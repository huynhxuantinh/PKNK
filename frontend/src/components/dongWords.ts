const digits = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín']

export function dongWords(value: string) {
  let n = Number(value)
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) return ''
  if (!n) return 'Không đồng'
  const parts: string[] = []
  for (const scale of ['', 'nghìn', 'triệu', 'tỷ']) {
    const group = n % 1000
    n = Math.floor(n / 1000)
    if (!group) continue
    const hundreds = Math.floor(group / 100)
    const tens = Math.floor(group / 10) % 10
    const units = group % 10
    const words = []
    if (hundreds || n) words.push(digits[hundreds], 'trăm')
    if (tens > 1) words.push(digits[tens], 'mươi')
    else if (tens) words.push('mười')
    else if (units && (hundreds || n)) words.push('lẻ')
    if (units) words.push(units === 5 && tens ? 'lăm' : units === 1 && tens > 1 ? 'mốt' : digits[units])
    if (scale) words.push(scale)
    parts.unshift(words.join(' '))
  }
  const result = parts.join(' ')
  return result[0].toUpperCase() + result.slice(1) + ' đồng'
}
