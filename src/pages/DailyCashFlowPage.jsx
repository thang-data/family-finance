import { useState, useMemo, useEffect, useCallback } from 'react'
import { collection, doc, setDoc, onSnapshot, getDocs } from 'firebase/firestore'
import { db } from '../firebase'
import { logActivity } from '../utils/activityLog'

function fmt(n) {
  return Number(n || 0).toLocaleString('vi-VN')
}

function formatDateVN(dateStr) {
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

export default function DailyCashFlowPage() {
  const now = new Date()
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const [selectedDate, setSelectedDate] = useState(todayKey)
  const [dayData, setDayData] = useState(null)
  const [allDaysInMonth, setAllDaysInMonth] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasChanges, setHasChanges] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const selectedMonthKey = selectedDate.slice(0, 7)

  // Load day data
  useEffect(() => {
    setLoading(true)
    setSaved(false)
    setHasChanges(false)
    const unsub = onSnapshot(doc(db, 'daily_cashflow', selectedDate), (snap) => {
      if (snap.exists()) {
        setDayData(snap.data())
      } else {
        setDayData({ items: [], note: '' })
      }
      setLoading(false)
    })
    return unsub
  }, [selectedDate])

  // Load all days in selected month
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'daily_cashflow'), (snap) => {
      const days = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((d) => d.id.startsWith(selectedMonthKey))
        .sort((a, b) => a.id.localeCompare(b.id))
      setAllDaysInMonth(days)
    })
    return unsub
  }, [selectedMonthKey])

  const addItem = useCallback(() => {
    setDayData((prev) => ({
      ...prev,
      items: [...(prev.items || []), { name: '', amount: '' }],
    }))
    setHasChanges(true)
    setSaved(false)
  }, [])

  const updateItem = useCallback((index, field, value) => {
    setDayData((prev) => {
      const items = [...(prev.items || [])]
      items[index] = { ...items[index], [field]: value }
      return { ...prev, items }
    })
    setHasChanges(true)
    setSaved(false)
  }, [])

  const removeItem = useCallback((index) => {
    setDayData((prev) => ({
      ...prev,
      items: (prev.items || []).filter((_, i) => i !== index),
    }))
    setHasChanges(true)
    setSaved(false)
  }, [])

  const updateNote = useCallback((value) => {
    setDayData((prev) => ({ ...prev, note: value }))
    setHasChanges(true)
    setSaved(false)
  }, [])

  // Day total
  const dayTotal = useMemo(() => {
    if (!dayData) return 0
    return (dayData.items || []).reduce((s, i) => s + (Number(i.amount) || 0), 0)
  }, [dayData])

  // Month summary
  const monthSummary = useMemo(() => {
    let total = 0
    for (const day of allDaysInMonth) {
      for (const item of (day.items || [])) {
        total += Number(item.amount) || 0
      }
    }
    return { total }
  }, [allDaysInMonth])

  // Sync to monthly cashflow
  const syncMonthToFirestore = async () => {
    const snap = await getDocs(collection(db, 'daily_cashflow'))
    const days = snap.docs
      .filter((d) => d.id.startsWith(selectedMonthKey))
      .map((d) => ({ id: d.id, ...d.data() }))

    let totalExpense = 0
    const items = []

    for (const day of days) {
      for (const item of (day.items || [])) {
        const amt = Number(item.amount) || 0
        if (amt <= 0) continue
        totalExpense += amt
        items.push({
          name: `${item.name} ${formatDateVN(day.id)}`,
          amount: String(amt),
          type: 'expense',
        })
      }
    }

    const monthDocRef = doc(db, 'cashflow_monthly', selectedMonthKey)
    const existingSnap = await getDocs(collection(db, 'cashflow_monthly'))
    const existing = existingSnap.docs.find((d) => d.id === selectedMonthKey)?.data() || {}

    await setDoc(monthDocRef, {
      ...existing,
      month: selectedMonthKey,
      expense: String(totalExpense),
      items,
      dailySyncedAt: Date.now(),
      updatedAt: Date.now(),
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await setDoc(doc(db, 'daily_cashflow', selectedDate), {
        ...dayData,
        date: selectedDate,
        updatedAt: Date.now(),
      })
      setHasChanges(false)
      setSaved(true)
      logActivity('daily_cashflow_save', `Chi ngày ${formatDateVN(selectedDate)}: ${fmt(dayTotal)} VND`)

      // Auto sync to monthly
      await syncMonthToFirestore()

      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      alert('Lỗi khi lưu: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  const goDay = (dir) => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() + dir)
    setSelectedDate(d.toISOString().slice(0, 10))
    setHasChanges(false)
    setSaved(false)
  }

  if (loading) return <div className="text-center py-10">Đang tải...</div>

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Chi tiêu hàng ngày</h1>

      {/* Date picker */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => goDay(-1)} className="px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm">&larr;</button>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => { setSelectedDate(e.target.value); setHasChanges(false); setSaved(false) }}
          className="border rounded-lg px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-blue-500"
        />
        <button onClick={() => goDay(1)} className="px-3 py-2 bg-white border rounded-lg hover:bg-gray-50 text-sm">&rarr;</button>
      </div>

      {/* Day total */}
      <div className="bg-red-50 rounded-lg shadow p-4 mb-6">
        <div className="text-sm text-gray-500">Tổng chi hôm nay</div>
        <div className="text-xl font-bold text-red-600">{fmt(dayTotal)} VND</div>
      </div>

      {/* Items */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-gray-700">Các khoản chi</h3>
          <button onClick={addItem} className="text-blue-600 text-sm hover:underline">+ Thêm</button>
        </div>

        {(dayData.items || []).length === 0 && (
          <div className="text-center py-6 text-gray-400 text-sm">Chưa có khoản nào.</div>
        )}

        <div className="space-y-2">
          {(dayData.items || []).map((item, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input
                type="text"
                value={item.name || ''}
                onChange={(e) => updateItem(i, 'name', e.target.value)}
                className="flex-1 border rounded px-3 py-2 text-sm"
                placeholder="Tên khoản (VD: Ăn trưa)"
              />
              <input
                type="number"
                value={item.amount || ''}
                onChange={(e) => updateItem(i, 'amount', e.target.value)}
                className="w-28 md:w-36 border rounded px-3 py-2 text-sm text-right"
                placeholder="Số tiền"
              />
              <button onClick={() => removeItem(i)} className="text-red-500 hover:text-red-700 text-sm px-1">X</button>
            </div>
          ))}
        </div>

        <div className="mt-3">
          <input
            type="text"
            value={dayData.note || ''}
            onChange={(e) => updateNote(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
            placeholder="Ghi chú..."
          />
        </div>
      </div>

      {/* Save */}
      {hasChanges && (
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={handleSave}
            disabled={saving}
            className={`px-6 py-3 rounded-lg text-sm font-medium text-white ${saving ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-700'}`}
          >
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
          {saved && <span className="text-green-600 text-sm font-medium">Đã lưu!</span>}
        </div>
      )}
      {!hasChanges && saved && <div className="mb-6"><span className="text-green-600 text-sm font-medium">Đã lưu & đồng bộ sang Thu/Chi tháng!</span></div>}

      {/* Month summary */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-gray-700">Tổng chi tháng {selectedMonthKey.slice(5)}/{selectedMonthKey.slice(0, 4)}</h3>
          <span className="text-xs text-green-600">Tự đồng bộ khi lưu</span>
        </div>

        <div className="bg-red-50 rounded p-3 mb-4">
          <div className="text-sm text-gray-500">Tổng chi cả tháng</div>
          <div className="text-xl font-bold text-red-600">{fmt(monthSummary.total)} VND</div>
        </div>

        {allDaysInMonth.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b">
                  <th className="px-3 py-2 text-left font-medium text-gray-600">Ngày</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">Chi tiết</th>
                  <th className="px-3 py-2 text-right font-medium text-gray-600">Tổng chi</th>
                </tr>
              </thead>
              <tbody>
                {allDaysInMonth.map((day) => {
                  const items = day.items || []
                  const total = items.reduce((s, i) => s + (Number(i.amount) || 0), 0)
                  return (
                    <tr
                      key={day.id}
                      onClick={() => { setSelectedDate(day.id); setHasChanges(false); setSaved(false); window.scrollTo(0, 0) }}
                      className={`border-b cursor-pointer hover:bg-gray-50 ${day.id === selectedDate ? 'bg-blue-50' : ''}`}
                    >
                      <td className="px-3 py-2 font-medium">{formatDateVN(day.id)}</td>
                      <td className="px-3 py-2 text-xs text-gray-500 max-w-[200px] truncate">
                        {items.map((i) => `${i.name} (${fmt(i.amount)})`).filter(Boolean).join(', ') || '-'}
                      </td>
                      <td className="px-3 py-2 text-right text-red-600 font-medium">{fmt(total)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
