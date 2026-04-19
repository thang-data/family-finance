import { useState, useMemo, useEffect, useCallback } from 'react'
import { collection, doc, setDoc, onSnapshot, getDocs } from 'firebase/firestore'
import { db } from '../firebase'
import { exportCashFlowMonthExcel, exportCashFlowOverviewExcel } from '../utils/exportExcel'
import { logActivity } from '../utils/activityLog'
import { exportToPng, exportToPdf } from '../utils/exportImage'

function fmt(n) {
  return Number(n || 0).toLocaleString('vi-VN')
}

function getMonthOptions() {
  const options = []
  const now = new Date()
  for (let i = -6; i <= 36; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`
    options.push({ key, label })
  }
  return options
}

const monthOptions = getMonthOptions()

export default function CashFlowPage() {
  const now = new Date()
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey)
  const [allMonthData, setAllMonthData] = useState({})
  const [allBankData, setAllBankData] = useState({})
  const [loading, setLoading] = useState(true)
  const [hasChanges, setHasChanges] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [viewMode, setViewMode] = useState('single') // 'single' | 'overview'

  // Load ALL month data + bank data
  useEffect(() => {
    const unsub1 = onSnapshot(collection(db, 'cashflow_monthly'), (snap) => {
      const map = {}
      snap.docs.forEach((d) => { map[d.id] = d.data() })
      setAllMonthData(map)
      setLoading(false)
    })
    const unsub2 = onSnapshot(collection(db, 'cashflow_bank'), (snap) => {
      const map = {}
      snap.docs.forEach((d) => { map[d.id] = d.data() })
      setAllBankData(map)
    })
    return () => { unsub1(); unsub2() }
  }, [])

  const monthData = allMonthData[selectedMonth] || { income: '', expense: '', note: '', items: [] }
  const bankData = allBankData[selectedMonth] || null

  const updateField = useCallback((field, value) => {
    setAllMonthData((prev) => ({
      ...prev,
      [selectedMonth]: { ...(prev[selectedMonth] || {}), [field]: value },
    }))
    setHasChanges(true)
    setSaved(false)
  }, [selectedMonth])

  const addItem = useCallback(() => {
    setAllMonthData((prev) => {
      const cur = prev[selectedMonth] || {}
      return { ...prev, [selectedMonth]: { ...cur, items: [...(cur.items || []), { name: '', amount: '', type: 'expense' }] } }
    })
    setHasChanges(true)
    setSaved(false)
  }, [selectedMonth])

  const updateItem = useCallback((index, field, value) => {
    setAllMonthData((prev) => {
      const cur = { ...(prev[selectedMonth] || {}) }
      const items = [...(cur.items || [])]
      items[index] = { ...items[index], [field]: value }
      return { ...prev, [selectedMonth]: { ...cur, items } }
    })
    setHasChanges(true)
    setSaved(false)
  }, [selectedMonth])

  const removeItem = useCallback((index) => {
    setAllMonthData((prev) => {
      const cur = { ...(prev[selectedMonth] || {}) }
      return { ...prev, [selectedMonth]: { ...cur, items: (cur.items || []).filter((_, i) => i !== index) } }
    })
    setHasChanges(true)
    setSaved(false)
  }, [selectedMonth])

  // Calculate single month totals
  function calcMonth(mk) {
    const md = allMonthData[mk] || {}
    const bd = allBankData[mk] || null
    const baseIncome = Number(md.income || 0)
    const baseExpense = Number(md.expense || 0)
    const items = md.items || []
    const itemIncome = items.filter((i) => i.type === 'income').reduce((s, i) => s + Number(i.amount || 0), 0)
    const itemExpense = items.filter((i) => i.type === 'expense').reduce((s, i) => s + Number(i.amount || 0), 0)
    const totalIncome = baseIncome + itemIncome
    const totalExpense = baseExpense + itemExpense
    const bankTotal = bd ? Number(bd.bankSaving || 0) : 0
    const net = totalIncome - totalExpense - bankTotal
    return { totalIncome, totalExpense, bankTotal, net }
  }

  const calcTotals = useMemo(() => calcMonth(selectedMonth), [allMonthData, allBankData, selectedMonth])

  // Calculate overview with carry-over
  const overviewData = useMemo(() => {
    let carry = 0
    return monthOptions.map((m) => {
      const calc = calcMonth(m.key)
      const hasData = allMonthData[m.key] || allBankData[m.key]
      const netWithCarry = calc.net + carry
      const result = {
        ...m,
        ...calc,
        carryFromPrev: carry,
        netWithCarry,
        hasData: !!hasData,
      }
      // Nếu âm → dồn sang tháng sau
      carry = netWithCarry < 0 ? netWithCarry : 0
      return result
    })
  }, [allMonthData, allBankData])

  const handleSave = async () => {
    setSaving(true)
    try {
      await setDoc(doc(db, 'cashflow_monthly', selectedMonth), {
        ...monthData,
        month: selectedMonth,
        updatedAt: Date.now(),
      })
      setHasChanges(false)
      setSaved(true)
      logActivity('cashflow_save', `Thu chi ${selectedMonth}`)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      alert('Lỗi khi lưu: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  const goMonth = (dir) => {
    const idx = monthOptions.findIndex((m) => m.key === selectedMonth)
    const next = idx + dir
    if (next >= 0 && next < monthOptions.length) {
      setSelectedMonth(monthOptions[next].key)
      setHasChanges(false)
      setSaved(false)
    }
  }

  if (loading) return <div className="text-center py-10">Đang tải...</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Thu chi hàng tháng</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setViewMode('single')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              viewMode === 'single' ? 'bg-blue-600 text-white' : 'bg-white border text-gray-600'
            }`}
          >
            Theo tháng
          </button>
          <button
            onClick={() => setViewMode('overview')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              viewMode === 'overview' ? 'bg-blue-600 text-white' : 'bg-white border text-gray-600'
            }`}
          >
            Tổng quan
          </button>
        </div>
      </div>

      {/* ========== OVERVIEW MODE ========== */}
      {viewMode === 'overview' && (
        <div>
          <div className="flex justify-end mb-3 gap-2">
            <button
              onClick={async () => { try { await exportCashFlowOverviewExcel(overviewData) } catch(e) { console.error(e); alert('Lỗi: ' + e.message) } }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-green-700 border border-green-300 hover:bg-green-50"
            >
              Excel
            </button>
            <button
              onClick={() => exportToPng('cashflow-overview-area', 'tong-quan-thu-chi')}
              className="px-4 py-2 rounded-lg text-sm font-medium text-blue-700 border border-blue-300 hover:bg-blue-50"
            >
              PNG
            </button>
            <button
              onClick={() => exportToPdf('cashflow-overview-area', 'tong-quan-thu-chi')}
              className="px-4 py-2 rounded-lg text-sm font-medium text-purple-700 border border-purple-300 hover:bg-purple-50"
            >
              PDF
            </button>
          </div>
          <div id="cashflow-overview-area" className="bg-white rounded-lg shadow overflow-x-auto">
            <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b">
                <th className="px-4 py-3 text-left font-medium text-gray-600">Tháng</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Thu</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Chi</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Trả nợ vay</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Còn lại</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Nợ dồn từ trước</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Thực tế còn</th>
                <th className="px-4 py-3 text-center font-medium text-gray-600">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {overviewData.filter((m) => m.hasData || m.bankTotal > 0).map((m) => (
                <tr
                  key={m.key}
                  onClick={() => { setSelectedMonth(m.key); setViewMode('single') }}
                  className={`border-b cursor-pointer hover:bg-gray-50 ${
                    m.netWithCarry < 0 ? 'bg-red-50' : ''
                  } ${m.key === currentMonthKey ? 'border-l-4 border-l-blue-500' : ''}`}
                >
                  <td className="px-4 py-2 font-medium">{m.label}</td>
                  <td className="px-4 py-2 text-right text-green-600">{m.totalIncome > 0 ? fmt(m.totalIncome) : '-'}</td>
                  <td className="px-4 py-2 text-right text-red-600">{m.totalExpense > 0 ? fmt(m.totalExpense) : '-'}</td>
                  <td className="px-4 py-2 text-right text-orange-600">{m.bankTotal > 0 ? fmt(m.bankTotal) : '-'}</td>
                  <td className={`px-4 py-2 text-right font-medium ${m.net >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                    {fmt(m.net)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {m.carryFromPrev < 0 ? (
                      <span className="text-red-600 font-medium">{fmt(m.carryFromPrev)}</span>
                    ) : '-'}
                  </td>
                  <td className={`px-4 py-2 text-right font-bold ${m.netWithCarry >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                    {fmt(m.netWithCarry)}
                  </td>
                  <td className="px-4 py-2 text-center">
                    {m.netWithCarry >= 0 ? (
                      <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs">Đủ</span>
                    ) : (
                      <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs">Thiếu {fmt(Math.abs(m.netWithCarry))}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========== SINGLE MONTH MODE ========== */}
      {viewMode === 'single' && (
        <>
          {/* Month selector */}
          <div id="cashflow-month-area">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => goMonth(-1)} className="px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm">&larr;</button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => { setSelectedMonth(e.target.value); setHasChanges(false); setSaved(false) }}
              className="border rounded-lg px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-blue-500"
            />
            <button onClick={() => goMonth(1)} className="px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm">&rarr;</button>
          </div>

          {/* Carry-over warning */}
          {(() => {
            const overview = overviewData.find((m) => m.key === selectedMonth)
            if (!overview || overview.carryFromPrev >= 0) return null
            return (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm">
                <strong className="text-red-700">Nợ dồn từ tháng trước: {fmt(Math.abs(overview.carryFromPrev))} VND</strong>
                <span className="text-red-600 ml-2">Tháng này cần bù thêm khoản thiếu này.</span>
              </div>
            )
          })()}

          {/* Summary cards */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
            <div className="bg-green-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Tổng thu</div>
              <div className="text-lg font-bold text-green-600">{fmt(calcTotals.totalIncome)} VND</div>
            </div>
            <div className="bg-red-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Tổng chi</div>
              <div className="text-lg font-bold text-red-600">{fmt(calcTotals.totalExpense)} VND</div>
            </div>
            <div className="bg-orange-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Trả nợ vay</div>
              <div className="text-lg font-bold text-orange-600">{fmt(calcTotals.bankTotal)} VND</div>
            </div>
            <div className={`rounded-lg shadow p-4 ${calcTotals.net >= 0 ? 'bg-blue-50' : 'bg-red-50'}`}>
              <div className="text-sm text-gray-500">Còn lại tháng này</div>
              <div className={`text-lg font-bold ${calcTotals.net >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                {fmt(calcTotals.net)} VND
              </div>
            </div>
            {(() => {
              const overview = overviewData.find((m) => m.key === selectedMonth)
              if (!overview) return null
              return (
                <div className={`rounded-lg shadow p-4 ${overview.netWithCarry >= 0 ? 'bg-green-50' : 'bg-red-100'}`}>
                  <div className="text-sm text-gray-500">Thực tế còn (sau dồn)</div>
                  <div className={`text-lg font-bold ${overview.netWithCarry >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                    {fmt(overview.netWithCarry)} VND
                  </div>
                </div>
              )
            })()}
          </div>

          {/* Bank auto data */}
          {bankData && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6">
              <h3 className="font-medium text-orange-700 mb-2">Trả nợ vay tháng này (tự động)</h3>
              <div className="grid grid-cols-3 gap-4 text-sm mb-3">
                <div>
                  <span className="text-gray-500">Tổng: </span>
                  <strong className="text-orange-600">{fmt(bankData.bankSaving)} VND</strong>
                </div>
                <div>
                  <span className="text-gray-500">Phần lãi: </span>
                  <strong className="text-red-600">{fmt(bankData.bankInterest)} VND</strong>
                </div>
                <div>
                  <span className="text-gray-500">Phần gốc: </span>
                  <strong className="text-green-600">{fmt(bankData.bankPrincipal)} VND</strong>
                </div>
              </div>
              {bankData.details && bankData.details.length > 0 && (
                <div className="border-t border-orange-200 pt-2">
                  <div className="text-xs text-gray-500 mb-1">Chi tiết theo khoản vay:</div>
                  {bankData.details.map((d, i) => (
                    <div key={i} className="flex justify-between text-xs py-0.5">
                      <span className="text-gray-600">{d.name}</span>
                      <span>
                        Lãi: <span className="text-red-600">{fmt(d.interest)}</span>
                        {' · '}Gốc: <span className="text-green-600">{fmt(d.principal)}</span>
                        {' · '}Tổng: <strong className="text-orange-600">{fmt(d.interest + d.principal)}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Main income/expense form */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tiền thu (VND)</label>
                <input
                  type="number"
                  value={monthData.income || ''}
                  onChange={(e) => updateField('income', e.target.value)}
                  className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-green-500"
                  placeholder="VD: 20000000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tiền chi (VND)</label>
                <input
                  type="number"
                  value={monthData.expense || ''}
                  onChange={(e) => updateField('expense', e.target.value)}
                  className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-red-500"
                  placeholder="VD: 10000000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={monthData.note || ''}
                  onChange={(e) => updateField('note', e.target.value)}
                  className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="Ghi chú..."
                />
              </div>
            </div>

            {/* Detail items */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-medium text-gray-700">Chi tiết khoản thu/chi</h3>
                <button onClick={addItem} className="text-blue-600 text-sm hover:underline">+ Thêm khoản</button>
              </div>
              {(monthData.items || []).length > 0 && (
                <div className="space-y-2">
                  {(monthData.items || []).map((item, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <input
                        type="text"
                        value={item.name || ''}
                        onChange={(e) => updateItem(i, 'name', e.target.value)}
                        className="flex-1 border rounded px-3 py-2 text-sm"
                        placeholder="Tên khoản"
                      />
                      <input
                        type="number"
                        value={item.amount || ''}
                        onChange={(e) => updateItem(i, 'amount', e.target.value)}
                        className="w-36 border rounded px-3 py-2 text-sm text-right"
                        placeholder="Số tiền"
                      />
                      <select
                        value={item.type || 'expense'}
                        onChange={(e) => updateItem(i, 'type', e.target.value)}
                        className={`border rounded px-3 py-2 text-sm ${item.type === 'income' ? 'text-green-600' : 'text-red-600'}`}
                      >
                        <option value="income">Thu</option>
                        <option value="expense">Chi</option>
                      </select>
                      <button onClick={() => removeItem(i)} className="text-red-500 hover:text-red-700 text-sm px-2">X</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          </div>{/* end cashflow-month-area */}

          {/* Save & Export */}
          <div className="flex items-center gap-3 flex-wrap mt-4">
            {hasChanges && (
              <button
                onClick={handleSave}
                disabled={saving}
                className={`px-6 py-3 rounded-lg text-sm font-medium text-white transition-colors ${
                  saving ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            )}
            {saved && <span className="text-green-600 text-sm font-medium">Đã lưu!</span>}
            <button
              onClick={async () => {
                try {
                  const overview = overviewData.find((m) => m.key === selectedMonth)
                  const label = monthOptions.find((m) => m.key === selectedMonth)?.label || selectedMonth
                  await exportCashFlowMonthExcel(selectedMonth, label, monthData, bankData, calcTotals, overview)
                } catch (err) {
                  console.error('Export error:', err)
                  alert('Lỗi xuất Excel: ' + err.message)
                }
              }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-green-700 border border-green-300 hover:bg-green-50"
            >
              Excel
            </button>
            <button
              onClick={() => exportToPng('cashflow-month-area', `thu-chi-${selectedMonth}`)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-blue-700 border border-blue-300 hover:bg-blue-50"
            >
              PNG
            </button>
            <button
              onClick={() => exportToPdf('cashflow-month-area', `thu-chi-${selectedMonth}`)}
              className="px-4 py-2 rounded-lg text-sm font-medium text-purple-700 border border-purple-300 hover:bg-purple-50"
            >
              PDF
            </button>
          </div>
        </>
      )}
    </div>
  )
}
