import { useState, useEffect, useMemo, useCallback } from 'react'
import { exportLoanExcel } from '../utils/exportExcel'
import { exportToPng, exportToPdf } from '../utils/exportImage'
import { logActivity } from '../utils/activityLog'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import { doc, setDoc, deleteDoc, onSnapshot, collection, getDocs, writeBatch, addDoc } from 'firebase/firestore'
import { db } from '../firebase'

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, BarElement, Title, Tooltip, Legend, Filler)

function fmt(n) {
  return Math.round(n).toLocaleString('vi-VN')
}

function getMonthLabel(startDate, monthOffset) {
  const d = new Date(startDate)
  d.setMonth(d.getMonth() + monthOffset)
  return `T${d.getMonth() + 1}/${d.getFullYear()}`
}

function getMonthKey(startDate, monthOffset) {
  const d = new Date(startDate)
  d.setMonth(d.getMonth() + monthOffset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const LOAN_TYPES = [
  { value: 'bank', label: 'Ngân hàng' },
  { value: 'personal', label: 'Cá nhân' },
  { value: 'company', label: 'Công ty' },
  { value: 'family', label: 'Gia đình' },
  { value: 'other', label: 'Khác' },
]

function calcSchedule(principal, annualRate, startDate, yearlyPrincipals, interestCycle = 3) {
  if (principal <= 0 || !startDate) return []
  const monthlyRate = annualRate / 12 / 100
  const cycle = Number(interestCycle) || 3
  let remain = principal
  const result = []
  let month = 0

  while (remain > 0) {
    month++
    const label = getMonthLabel(startDate, month - 1)
    const monthKey = getMonthKey(startDate, month - 1)
    const isCycleEnd = month % cycle === 0
    const isYearEnd = month % 12 === 0
    const yearIndex = Math.ceil(month / 12)

    let interestPayment = 0
    let principalPayment = 0

    if (isCycleEnd) {
      interestPayment = remain * monthlyRate * cycle
    }
    if (isYearEnd) {
      const gocNam = Number(yearlyPrincipals[yearIndex]) || 0
      principalPayment = Math.min(gocNam, remain)
      remain -= principalPayment
    }

    result.push({
      month, label, monthKey, yearIndex,
      interestPayment, principalPayment,
      totalPayment: interestPayment + principalPayment,
      remain: Math.max(remain, 0),
      isCycleEnd, isYearEnd,
    })

    if (month > 600) break
    if (isYearEnd && principalPayment === 0 && remain > 0) {
      let extra = 0
      while (extra < 12) {
        month++; extra++
        const lbl = getMonthLabel(startDate, month - 1)
        const mk = getMonthKey(startDate, month - 1)
        const cEnd = month % cycle === 0
        const yEnd = month % 12 === 0
        const yIdx = Math.ceil(month / 12)
        let ip = 0
        if (cEnd) ip = remain * monthlyRate * cycle
        result.push({
          month, label: lbl, monthKey: mk, yearIndex: yIdx,
          interestPayment: ip, principalPayment: 0, totalPayment: ip,
          remain, isCycleEnd: cEnd, isYearEnd: yEnd,
        })
      }
      break
    }
  }
  return result
}

function generateBankPayments(schedule, startDate, interestCycle = 3) {
  const cycle = Number(interestCycle) || 3
  const monthlyBankPayment = {}
  for (const r of schedule) {
    if (!monthlyBankPayment[r.monthKey]) {
      monthlyBankPayment[r.monthKey] = { interest: 0, principal: 0, label: r.label }
    }
    if (r.isCycleEnd) {
      const perMonth = r.interestPayment / cycle
      for (let i = 0; i < cycle; i++) {
        const mk = getMonthKey(startDate, r.month - 1 - i)
        if (!monthlyBankPayment[mk]) {
          monthlyBankPayment[mk] = { interest: 0, principal: 0, label: getMonthLabel(startDate, r.month - 1 - i) }
        }
        monthlyBankPayment[mk].interest += perMonth
      }
    }
    if (r.isYearEnd && r.principalPayment > 0) {
      const perMonth = r.principalPayment / 12
      for (let i = 0; i < 12; i++) {
        const mk = getMonthKey(startDate, r.month - 1 - i)
        if (!monthlyBankPayment[mk]) {
          monthlyBankPayment[mk] = { interest: 0, principal: 0, label: getMonthLabel(startDate, r.month - 1 - i) }
        }
        monthlyBankPayment[mk].principal += perMonth
      }
    }
  }
  return monthlyBankPayment
}

// ---- Loan Detail Component ----
function LoanDetail({ loan, onSave, onDelete }) {
  const [form, setForm] = useState({
    name: loan.name || '',
    type: loan.type || 'bank',
    loanAmount: loan.loanAmount || '',
    annualRate: loan.annualRate || '',
    interestCycle: loan.interestCycle || '3',
    startDate: loan.startDate || '2026-04-01',
    yearlyPrincipals: loan.yearlyPrincipals || {},
    note: loan.note || '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)

  const updateForm = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    setHasChanges(true)
    setSaved(false)
  }

  const updateYearlyPrincipal = (yearIndex, value) => {
    setForm((prev) => ({
      ...prev,
      yearlyPrincipals: { ...prev.yearlyPrincipals, [yearIndex]: value },
    }))
    setHasChanges(true)
    setSaved(false)
  }

  const P = Number(form.loanAmount) || 0
  const rate = Number(form.annualRate) || 0

  const schedule = useMemo(
    () => calcSchedule(P, rate, form.startDate, form.yearlyPrincipals, form.interestCycle),
    [P, rate, form.startDate, form.yearlyPrincipals]
  )

  const paymentRows = useMemo(() => schedule.filter((r) => r.totalPayment > 0 || r.isYearEnd), [schedule])

  const summary = useMemo(() => {
    if (schedule.length === 0) return null
    const totalInterest = schedule.reduce((s, r) => s + r.interestPayment, 0)
    const totalPrincipal = schedule.reduce((s, r) => s + r.principalPayment, 0)
    const remainingDebt = schedule.length > 0 ? schedule[schedule.length - 1].remain : P
    return { totalInterest, totalPrincipal, totalPayment: totalInterest + totalPrincipal, remainingDebt }
  }, [schedule, P])

  const chartData = useMemo(() => {
    if (paymentRows.length === 0) return null
    const yearlyData = []
    let cur = null
    for (const r of schedule) {
      if (!cur || cur.year !== r.yearIndex) {
        cur = { year: r.yearIndex, label: `Năm ${r.yearIndex}`, interest: 0, principal: 0, remain: 0 }
        yearlyData.push(cur)
      }
      cur.interest += r.interestPayment
      cur.principal += r.principalPayment
      cur.remain = r.remain
    }
    return {
      labels: yearlyData.map((d) => d.label),
      datasets: [
        { label: 'Dư nợ còn lại', data: yearlyData.map((d) => Math.round(d.remain)), borderColor: '#3b82f6', backgroundColor: '#3b82f633', fill: true, tension: 0.3 },
        { label: 'Lãi trả trong năm', data: yearlyData.map((d) => Math.round(d.interest)), borderColor: '#ef4444', fill: false, tension: 0.3 },
        { label: 'Gốc trả trong năm', data: yearlyData.map((d) => Math.round(d.principal)), borderColor: '#22c55e', fill: false, tension: 0.3 },
      ],
    }
  }, [schedule, paymentRows])

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(loan.id, form, schedule)
      setHasChanges(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      alert('Lỗi khi lưu: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  const typeLabel = LOAN_TYPES.find((t) => t.value === form.type)?.label || form.type

  return (
    <div>
      <div id="loan-export-area">
      {/* Form */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tên khoản vay</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateForm('name', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
              placeholder="VD: Vay mua nhà ACB"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Loại vay</label>
            <select
              value={form.type}
              onChange={(e) => updateForm('type', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
            >
              {LOAN_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Số tiền vay (VND)</label>
            <input
              type="number"
              value={form.loanAmount}
              onChange={(e) => updateForm('loanAmount', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
              placeholder="VD: 500000000"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lãi suất (% / năm)</label>
            <input
              type="number"
              step="0.1"
              value={form.annualRate}
              onChange={(e) => updateForm('annualRate', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
              placeholder="VD: 8.5"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Kỳ trả lãi</label>
            <select
              value={form.interestCycle}
              onChange={(e) => updateForm('interestCycle', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
            >
              <option value="1">Hàng tháng</option>
              <option value="3">Hàng quý (3 tháng)</option>
              <option value="6">6 tháng</option>
              <option value="12">Hàng năm</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Ngày bắt đầu trả</label>
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => updateForm('startDate', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Ghi chú</label>
            <input
              type="text"
              value={form.note}
              onChange={(e) => updateForm('note', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
              placeholder="Ghi chú..."
            />
          </div>
        </div>

        {P > 0 && rate > 0 && (
          <div className="text-sm text-gray-500">
            Lãi suất tháng: <strong>{(rate / 12).toFixed(2)}%</strong>
            {' · '}Lãi trả mỗi {form.interestCycle == 1 ? 'tháng' : `${form.interestCycle} tháng`} · Gốc trả mỗi 12 tháng (nhập tại dòng <span className="bg-purple-100 text-purple-700 px-1 rounded text-xs">Gốc + Lãi</span>)
          </div>
        )}
      </div>

      {/* Summary */}
      {summary && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-red-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Tổng tiền vay</div>
              <div className="text-lg font-bold text-red-600">{fmt(P)} VND</div>
            </div>
            <div className="bg-orange-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Tổng tiền lãi</div>
              <div className="text-lg font-bold text-orange-600">{fmt(summary.totalInterest)} VND</div>
            </div>
            <div className="bg-blue-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Tổng phải trả</div>
              <div className="text-lg font-bold text-blue-700">{fmt(summary.totalPayment)} VND</div>
            </div>
            <div className="bg-green-50 rounded-lg shadow p-4">
              <div className="text-sm text-gray-500">Dư nợ còn lại</div>
              <div className="text-lg font-bold text-green-600">{fmt(summary.remainingDebt)} VND</div>
            </div>
          </div>

          {chartData && (
            <div className="bg-white rounded-lg shadow p-4 mb-6">
              <Line data={chartData} options={{
                responsive: true,
                plugins: { title: { display: true, text: `Biểu đồ - ${form.name || 'Khoản vay'}` }, legend: { position: 'top' } },
                scales: { y: { ticks: { callback: (v) => fmt(v) } } },
              }} />
            </div>
          )}

          <div className="bg-white rounded-lg shadow overflow-x-auto mb-6">
            <h2 className="px-4 py-3 font-bold text-gray-700 border-b">Lịch trả nợ chi tiết</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b">
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Tháng</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Thời điểm</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600">Loại</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Trả lãi</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Trả gốc</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Tổng trả</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Dư nợ còn lại</th>
                </tr>
              </thead>
              <tbody>
                {paymentRows.map((r) => (
                  <tr key={r.month} className={`border-b hover:bg-gray-50 ${r.isYearEnd ? 'bg-yellow-50' : ''}`}>
                    <td className="px-4 py-2">{r.month}</td>
                    <td className="px-4 py-2">{r.label}</td>
                    <td className="px-4 py-2 text-center">
                      {r.isYearEnd
                        ? <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded text-xs">Gốc + Lãi</span>
                        : <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs">Trả lãi</span>
                      }
                    </td>
                    <td className="px-4 py-2 text-right text-red-600">{r.interestPayment > 0 ? fmt(r.interestPayment) : '-'}</td>
                    <td className="px-4 py-2 text-right">
                      {r.isYearEnd ? (
                        <input
                          type="number"
                          value={form.yearlyPrincipals[r.yearIndex] ?? ''}
                          onChange={(e) => updateYearlyPrincipal(r.yearIndex, e.target.value)}
                          className="w-36 border border-green-300 rounded px-2 py-1 text-sm text-right text-green-700 bg-green-50 focus:ring-2 focus:ring-green-400"
                          placeholder="Nhập gốc trả..."
                        />
                      ) : '-'}
                    </td>
                    <td className="px-4 py-2 text-right font-medium">{r.totalPayment > 0 ? fmt(r.totalPayment) : '-'}</td>
                    <td className="px-4 py-2 text-right text-blue-600">{fmt(r.remain)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      </div>

      {/* Save, Export & Delete */}
      <div className="flex items-center gap-3 flex-wrap mt-4">
        {hasChanges && (
          <button
            onClick={handleSave}
            disabled={saving}
            className={`px-6 py-3 rounded-lg text-sm font-medium text-white transition-colors ${
              saving ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {saving ? 'Đang lưu...' : 'Lưu & Cập nhật thu chi'}
          </button>
        )}
        {saved && <span className="text-green-600 text-sm font-medium">Đã lưu!</span>}
        {summary && (
          <>
            <button
              onClick={() => { exportLoanExcel(form, schedule, summary); logActivity('export_excel', `Vay: ${form.name}`) }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-green-700 border border-green-300 hover:bg-green-50"
            >
              Excel
            </button>
            <button
              onClick={() => { exportToPng('loan-export-area', `vay-${form.name || 'khoan-vay'}`); logActivity('export_png', `Vay: ${form.name}`) }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-blue-700 border border-blue-300 hover:bg-blue-50"
            >
              PNG
            </button>
            <button
              onClick={() => { exportToPdf('loan-export-area', `vay-${form.name || 'khoan-vay'}`); logActivity('export_pdf', `Vay: ${form.name}`) }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-purple-700 border border-purple-300 hover:bg-purple-50"
            >
              PDF
            </button>
          </>
        )}
        <button
          onClick={() => onDelete(loan.id)}
          className="ml-auto px-4 py-2 rounded-lg text-sm text-red-600 border border-red-300 hover:bg-red-50"
        >
          Xóa khoản vay
        </button>
      </div>
    </div>
  )
}

// ---- Main Page ----
export default function LoanPage() {
  const [loans, setLoans] = useState([])
  const [selectedLoanId, setSelectedLoanId] = useState(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'loans'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      setLoans(list)
      if (!loaded) {
        if (list.length > 0 && !selectedLoanId) setSelectedLoanId(list[0].id)
        setLoaded(true)
      }
    })
    return unsub
  }, [loaded, selectedLoanId])

  const handleAddLoan = async () => {
    const ref = await addDoc(collection(db, 'loans'), {
      name: 'Khoản vay mới',
      type: 'bank',
      loanAmount: '',
      annualRate: '',
      startDate: '2026-04-01',
      yearlyPrincipals: {},
      note: '',
      createdAt: Date.now(),
    })
    setSelectedLoanId(ref.id)
    logActivity('loan_add', 'Khoản vay mới')
  }

  const handleSaveLoan = async (loanId, form, schedule) => {
    await setDoc(doc(db, 'loans', loanId), {
      ...form,
      updatedAt: Date.now(),
    }, { merge: true })
    await rebuildAllBankCashflow()
    logActivity('loan_save', form.name || loanId)
  }

  const handleDeleteLoan = async (loanId) => {
    if (!confirm('Xóa khoản vay này?')) return
    const name = loans.find((l) => l.id === loanId)?.name || loanId
    await deleteDoc(doc(db, 'loans', loanId))
    setSelectedLoanId(loans.find((l) => l.id !== loanId)?.id || null)
    await rebuildAllBankCashflow()
    logActivity('loan_delete', name)
  }

  const rebuildAllBankCashflow = async () => {
    // Get all loans fresh
    const loansSnap = await getDocs(collection(db, 'loans'))
    const allLoans = loansSnap.docs.map((d) => ({ id: d.id, ...d.data() }))

    // Aggregate all monthly payments
    const totalMonthly = {}
    for (const loan of allLoans) {
      const P = Number(loan.loanAmount) || 0
      const rate = Number(loan.annualRate) || 0
      const sched = calcSchedule(P, rate, loan.startDate, loan.yearlyPrincipals || {}, loan.interestCycle || 3)
      const payments = generateBankPayments(sched, loan.startDate, loan.interestCycle || 3)

      for (const [mk, entry] of Object.entries(payments)) {
        if (!totalMonthly[mk]) {
          totalMonthly[mk] = { interest: 0, principal: 0, label: entry.label, details: [] }
        }
        totalMonthly[mk].interest += entry.interest
        totalMonthly[mk].principal += entry.principal
        totalMonthly[mk].details.push({
          name: loan.name || 'Khoản vay',
          interest: Math.round(entry.interest),
          principal: Math.round(entry.principal),
        })
      }
    }

    // Delete old bank docs
    const bankSnap = await getDocs(collection(db, 'cashflow_bank'))
    const batch = writeBatch(db)
    bankSnap.docs.forEach((d) => batch.delete(d.ref))
    await batch.commit()

    // Write new
    for (const [mk, entry] of Object.entries(totalMonthly)) {
      const totalSave = Math.round(entry.interest + entry.principal)
      if (totalSave > 0) {
        await setDoc(doc(db, 'cashflow_bank', mk), {
          month: entry.label,
          bankSaving: String(totalSave),
          bankInterest: String(Math.round(entry.interest)),
          bankPrincipal: String(Math.round(entry.principal)),
          details: entry.details,
          updatedAt: Date.now(),
        })
      }
    }
  }

  const totalDebt = useMemo(
    () => loans.reduce((s, l) => s + (Number(l.loanAmount) || 0), 0),
    [loans]
  )

  const selectedLoan = loans.find((l) => l.id === selectedLoanId)

  if (!loaded) return <div className="text-center py-10">Đang tải...</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Quản lý vay</h1>
        <button
          onClick={handleAddLoan}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          + Thêm khoản vay
        </button>
      </div>

      {loans.length > 0 && (
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-500">
              Tổng nợ: <strong className="text-red-600">{fmt(totalDebt)} VND</strong>
              {' · '}{loans.length} khoản vay
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {loans.map((loan) => {
              const typeLabel = LOAN_TYPES.find((t) => t.value === loan.type)?.label || loan.type
              return (
                <button
                  key={loan.id}
                  onClick={() => setSelectedLoanId(loan.id)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors border ${
                    selectedLoanId === loan.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  <span>{loan.name || 'Chưa đặt tên'}</span>
                  <span className="ml-2 opacity-70 text-xs">({typeLabel})</span>
                  {loan.loanAmount && (
                    <span className="ml-2 text-xs opacity-70">{fmt(Number(loan.loanAmount))}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {loans.length === 0 && (
        <div className="text-center py-10 text-gray-500">
          Chưa có khoản vay nào. Nhấn "+ Thêm khoản vay" để bắt đầu.
        </div>
      )}

      {selectedLoan && (
        <LoanDetail
          key={selectedLoan.id}
          loan={selectedLoan}
          onSave={handleSaveLoan}
          onDelete={handleDeleteLoan}
        />
      )}
    </div>
  )
}
