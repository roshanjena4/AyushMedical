const cell = (v: unknown) => {
  if (typeof v === 'number') return String(v)
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // stop spreadsheets running text as a formula
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Opens in Excel; the leading mark makes Excel read it as UTF-8. */
export const downloadCsv = (name: string, rows: unknown[][]) =>
  download(name, '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8')
