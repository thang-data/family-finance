import ExcelJS from 'exceljs'

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function fmt(n) {
  return Math.round(Number(n) || 0)
}

function setHeaderStyle(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.border = {
      top: { style: 'thin' }, bottom: { style: 'thin' },
      left: { style: 'thin' }, right: { style: 'thin' },
    }
  })
  row.height = 24
}

function setBorder(cell) {
  cell.border = {
    top: { style: 'thin' }, bottom: { style: 'thin' },
    left: { style: 'thin' }, right: { style: 'thin' },
  }
}

function setNumberFormat(cell) {
  cell.numFmt = '#,##0'
  cell.alignment = { horizontal: 'right' }
}

function setCellColor(cell, argb) {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

function setFontColor(cell, argb) {
  cell.font = { ...cell.font, color: { argb } }
}

// ==================== LOAN EXPORT ====================
export async function exportLoanExcel(loanData, schedule, summary) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Family Finance'
  wb.created = new Date()

  const ws = wb.addWorksheet('Lịch trả nợ', { views: [{ state: 'frozen', ySplit: 1 }] })

  // Title
  ws.mergeCells('A1:G1')
  const titleCell = ws.getCell('A1')
  titleCell.value = `Lịch trả nợ - ${loanData.name || 'Khoản vay'}`
  titleCell.font = { bold: true, size: 16, color: { argb: 'FF1F4E79' } }
  titleCell.alignment = { horizontal: 'center' }

  // Loan info
  const info = [
    ['Số tiền vay:', fmt(loanData.loanAmount), '', 'Lãi suất/năm:', `${loanData.annualRate}%`],
    ['Ngày bắt đầu:', loanData.startDate, '', 'Loại vay:', loanData.type || ''],
  ]
  info.forEach((row, i) => {
    const r = ws.addRow(row)
    r.getCell(1).font = { bold: true, color: { argb: 'FF4472C4' } }
    r.getCell(2).numFmt = '#,##0'
    r.getCell(4).font = { bold: true, color: { argb: 'FF4472C4' } }
  })

  // Summary row
  ws.addRow([])
  if (summary) {
    const summaryHeaders = ['Tổng tiền vay', 'Tổng tiền lãi', 'Tổng phải trả', 'Dư nợ còn lại']
    const summaryValues = [fmt(loanData.loanAmount), fmt(summary.totalInterest), fmt(summary.totalPayment), fmt(summary.remainingDebt)]

    const hRow = ws.addRow(summaryHeaders)
    hRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5496' } }
      cell.alignment = { horizontal: 'center' }
      setBorder(cell)
    })

    const vRow = ws.addRow(summaryValues)
    vRow.getCell(1).font = { bold: true, color: { argb: 'FFFF0000' } }
    setCellColor(vRow.getCell(1), 'FFFFF2CC')
    vRow.getCell(2).font = { bold: true, color: { argb: 'FFED7D31' } }
    setCellColor(vRow.getCell(2), 'FFFFF2CC')
    vRow.getCell(3).font = { bold: true, color: { argb: 'FF2F5496' } }
    setCellColor(vRow.getCell(3), 'FFD6E4F0')
    vRow.getCell(4).font = { bold: true, color: { argb: 'FF548235' } }
    setCellColor(vRow.getCell(4), 'FFE2EFDA')
    vRow.eachCell((cell) => { setNumberFormat(cell); setBorder(cell) })
  }

  // Schedule table
  ws.addRow([])
  const headers = ['Tháng', 'Thời điểm', 'Loại', 'Trả lãi', 'Trả gốc', 'Tổng trả', 'Dư nợ còn lại']
  const headerRow = ws.addRow(headers)
  setHeaderStyle(headerRow)

  const paymentRows = schedule.filter((r) => r.totalPayment > 0 || r.isYearEnd)
  paymentRows.forEach((r) => {
    const row = ws.addRow([
      r.month,
      r.label,
      r.isYearEnd ? 'Gốc + Lãi' : 'Trả lãi',
      r.interestPayment > 0 ? fmt(r.interestPayment) : '',
      r.principalPayment > 0 ? fmt(r.principalPayment) : '',
      r.totalPayment > 0 ? fmt(r.totalPayment) : '',
      fmt(r.remain),
    ])

    row.eachCell((cell) => setBorder(cell))

    // Color coding
    if (r.isYearEnd) {
      row.eachCell((cell) => setCellColor(cell, 'FFFFF2CC')) // yellow bg
      row.getCell(3).font = { bold: true, color: { argb: 'FF7030A0' } }
    } else {
      row.getCell(3).font = { color: { argb: 'FFFF0000' } }
    }

    // Number formatting
    for (let i = 4; i <= 7; i++) {
      setNumberFormat(row.getCell(i))
    }

    // Font colors for values
    if (r.interestPayment > 0) setFontColor(row.getCell(4), 'FFFF0000')
    if (r.principalPayment > 0) setFontColor(row.getCell(5), 'FF548235')
    row.getCell(6).font = { bold: true }
    setFontColor(row.getCell(7), 'FF2F5496')
  })

  // Column widths
  ws.columns = [
    { width: 8 }, { width: 14 }, { width: 12 },
    { width: 16 }, { width: 16 }, { width: 16 }, { width: 18 },
  ]

  const buffer = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `vay-no-${loanData.name || 'khoan-vay'}-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

// ==================== CASHFLOW SINGLE MONTH EXPORT ====================
export async function exportCashFlowMonthExcel(monthKey, monthLabel, monthData, bankData, calcTotals, overviewRow) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(`Thu chi ${monthLabel.replace(/[*?:\\/\[\]]/g, '-')}`)

  // Title
  ws.mergeCells('A1:D1')
  const titleCell = ws.getCell('A1')
  titleCell.value = `Thu chi - ${monthLabel}`
  titleCell.font = { bold: true, size: 16, color: { argb: 'FF1F4E79' } }
  titleCell.alignment = { horizontal: 'center' }

  ws.addRow([])

  // Summary cards
  const summaryHeaders = ['Tổng thu', 'Tổng chi', 'Trả nợ vay', 'Còn lại', 'Thực tế còn (sau dồn)']
  const summaryValues = [
    fmt(calcTotals.totalIncome),
    fmt(calcTotals.totalExpense),
    fmt(calcTotals.bankTotal),
    fmt(calcTotals.net),
    overviewRow ? fmt(overviewRow.netWithCarry) : fmt(calcTotals.net),
  ]
  const summaryColors = ['FF548235', 'FFFF0000', 'FFED7D31', calcTotals.net >= 0 ? 'FF2F5496' : 'FFFF0000', overviewRow?.netWithCarry >= 0 ? 'FF548235' : 'FFFF0000']
  const summaryBg = ['FFE2EFDA', 'FFFFF2CC', 'FFFCE4D6', calcTotals.net >= 0 ? 'FFD6E4F0' : 'FFFFF2CC', overviewRow?.netWithCarry >= 0 ? 'FFE2EFDA' : 'FFFFF2CC']

  const hRow = ws.addRow(summaryHeaders)
  hRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5496' } }
    cell.alignment = { horizontal: 'center' }
    setBorder(cell)
  })

  const vRow = ws.addRow(summaryValues)
  vRow.eachCell((cell, i) => {
    setNumberFormat(cell)
    setBorder(cell)
    cell.font = { bold: true, color: { argb: summaryColors[i - 1] } }
    setCellColor(cell, summaryBg[i - 1])
  })

  // Carry warning
  if (overviewRow && overviewRow.carryFromPrev < 0) {
    ws.addRow([])
    const warnRow = ws.addRow([`Nợ dồn từ tháng trước: ${Math.round(Math.abs(overviewRow.carryFromPrev))} VND`])
    warnRow.getCell(1).font = { bold: true, color: { argb: 'FFFF0000' } }
    setCellColor(warnRow.getCell(1), 'FFFFF2CC')
  }

  // Bank data
  if (bankData) {
    ws.addRow([])
    const bankTitle = ws.addRow(['Trả nợ vay tháng này (tự động)'])
    bankTitle.getCell(1).font = { bold: true, color: { argb: 'FFED7D31' } }

    const bHeaders = ws.addRow(['Tổng tiết kiệm', 'Phần lãi', 'Phần gốc'])
    bHeaders.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFED7D31' } }
      cell.alignment = { horizontal: 'center' }
      setBorder(cell)
    })
    const bValues = ws.addRow([fmt(bankData.bankSaving), fmt(bankData.bankInterest), fmt(bankData.bankPrincipal)])
    bValues.eachCell((cell) => { setNumberFormat(cell); setBorder(cell) })
    setCellColor(bValues.getCell(1), 'FFFCE4D6')
    setFontColor(bValues.getCell(1), 'FFED7D31')
    setFontColor(bValues.getCell(2), 'FFFF0000')
    setFontColor(bValues.getCell(3), 'FF548235')

    if (bankData.details && bankData.details.length > 0) {
      ws.addRow(['Chi tiết theo khoản vay:'])
      bankData.details.forEach((d) => {
        const dRow = ws.addRow([d.name, `Lãi: ${fmt(d.interest)}`, `Gốc: ${fmt(d.principal)}`, `Tổng: ${fmt(d.interest + d.principal)}`])
        dRow.eachCell((cell) => setBorder(cell))
      })
    }
  }

  // Income/Expense detail
  ws.addRow([])
  const baseHeaders = ws.addRow(['Tiền thu', 'Tiền chi', 'Ghi chú'])
  baseHeaders.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } }
    cell.alignment = { horizontal: 'center' }
    setBorder(cell)
  })
  const baseValues = ws.addRow([fmt(monthData.income), fmt(monthData.expense), monthData.note || ''])
  baseValues.eachCell((cell) => setBorder(cell))
  setNumberFormat(baseValues.getCell(1))
  setNumberFormat(baseValues.getCell(2))
  setFontColor(baseValues.getCell(1), 'FF548235')
  setFontColor(baseValues.getCell(2), 'FFFF0000')

  // Detail items
  const items = monthData.items || []
  if (items.length > 0) {
    ws.addRow([])
    const iHeaders = ws.addRow(['Tên khoản', 'Số tiền', 'Loại'])
    iHeaders.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } }
      cell.alignment = { horizontal: 'center' }
      setBorder(cell)
    })
    items.forEach((item) => {
      const iRow = ws.addRow([item.name, fmt(item.amount), item.type === 'income' ? 'Thu' : 'Chi'])
      iRow.eachCell((cell) => setBorder(cell))
      setNumberFormat(iRow.getCell(2))
      setFontColor(iRow.getCell(2), item.type === 'income' ? 'FF548235' : 'FFFF0000')
      setFontColor(iRow.getCell(3), item.type === 'income' ? 'FF548235' : 'FFFF0000')
    })
  }

  ws.columns = [{ width: 22 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 20 }]

  const buffer = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `thu-chi-${monthKey}.xlsx`)
}

// ==================== CASHFLOW OVERVIEW EXPORT ====================
export async function exportCashFlowOverviewExcel(overviewData) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Tổng quan thu chi')

  ws.mergeCells('A1:H1')
  const titleCell = ws.getCell('A1')
  titleCell.value = 'Tổng quan thu chi hàng tháng'
  titleCell.font = { bold: true, size: 16, color: { argb: 'FF1F4E79' } }
  titleCell.alignment = { horizontal: 'center' }
  ws.addRow([])

  const headers = ['Tháng', 'Thu', 'Chi', 'Trả nợ vay', 'Còn lại', 'Nợ dồn từ trước', 'Thực tế còn', 'Trạng thái']
  const headerRow = ws.addRow(headers)
  setHeaderStyle(headerRow)

  const rows = overviewData.filter((m) => m.hasData || m.bankTotal > 0)
  rows.forEach((m) => {
    const row = ws.addRow([
      m.label,
      m.totalIncome > 0 ? fmt(m.totalIncome) : '',
      m.totalExpense > 0 ? fmt(m.totalExpense) : '',
      m.bankTotal > 0 ? fmt(m.bankTotal) : '',
      fmt(m.net),
      m.carryFromPrev < 0 ? fmt(m.carryFromPrev) : '',
      fmt(m.netWithCarry),
      m.netWithCarry >= 0 ? 'Đủ' : `Thiếu ${fmt(Math.abs(m.netWithCarry))}`,
    ])

    row.eachCell((cell) => setBorder(cell))

    // Red bg for negative months
    if (m.netWithCarry < 0) {
      row.eachCell((cell) => setCellColor(cell, 'FFFFF2CC'))
    }

    // Number formats
    for (let i = 2; i <= 7; i++) setNumberFormat(row.getCell(i))

    // Colors
    if (m.totalIncome > 0) setFontColor(row.getCell(2), 'FF548235')
    if (m.totalExpense > 0) setFontColor(row.getCell(3), 'FFFF0000')
    if (m.bankTotal > 0) setFontColor(row.getCell(4), 'FFED7D31')
    setFontColor(row.getCell(5), m.net >= 0 ? 'FF2F5496' : 'FFFF0000')
    if (m.carryFromPrev < 0) setFontColor(row.getCell(6), 'FFFF0000')
    row.getCell(7).font = { bold: true, color: { argb: m.netWithCarry >= 0 ? 'FF548235' : 'FFFF0000' } }

    // Status color
    const statusCell = row.getCell(8)
    statusCell.alignment = { horizontal: 'center' }
    if (m.netWithCarry >= 0) {
      setCellColor(statusCell, 'FFE2EFDA')
      statusCell.font = { bold: true, color: { argb: 'FF548235' } }
    } else {
      setCellColor(statusCell, 'FFFFF2CC')
      statusCell.font = { bold: true, color: { argb: 'FFFF0000' } }
    }
  })

  ws.columns = [
    { width: 18 }, { width: 16 }, { width: 16 }, { width: 16 },
    { width: 16 }, { width: 18 }, { width: 18 }, { width: 20 },
  ]

  const buffer = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `tong-quan-thu-chi-${new Date().toISOString().slice(0, 10)}.xlsx`)
}
