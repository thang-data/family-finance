import { useState, useEffect } from 'react'
import { collection, query, orderBy, limit, onSnapshot, startAfter, getDocs } from 'firebase/firestore'
import { db } from '../firebase'

function fmt(n) {
  return Number(n || 0).toLocaleString('vi-VN')
}

function timeAgo(ts) {
  if (!ts) return ''
  const now = Date.now()
  const diff = now - ts
  if (diff < 60000) return 'Vừa xong'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} phút trước`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} giờ trước`
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} ngày trước`
  return new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatDate(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleDateString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

const ACTION_COLORS = {
  login: 'bg-blue-100 text-blue-700',
  logout: 'bg-gray-100 text-gray-600',
  loan_save: 'bg-purple-100 text-purple-700',
  loan_add: 'bg-green-100 text-green-700',
  loan_delete: 'bg-red-100 text-red-700',
  cashflow_save: 'bg-orange-100 text-orange-700',
  asset_add: 'bg-green-100 text-green-700',
  asset_update: 'bg-yellow-100 text-yellow-700',
  asset_delete: 'bg-red-100 text-red-700',
  sheet_add: 'bg-teal-100 text-teal-700',
  sheet_delete: 'bg-red-100 text-red-700',
  export_excel: 'bg-green-100 text-green-700',
  export_png: 'bg-blue-100 text-blue-700',
  export_pdf: 'bg-purple-100 text-purple-700',
}

const ACTION_LABELS = {
  login: 'Đăng nhập',
  logout: 'Đăng xuất',
  loan_save: 'Lưu khoản vay',
  loan_add: 'Thêm khoản vay',
  loan_delete: 'Xóa khoản vay',
  cashflow_save: 'Lưu thu chi',
  asset_add: 'Thêm tài sản',
  asset_update: 'Cập nhật tài sản',
  asset_delete: 'Xóa tài sản',
  sheet_add: 'Tạo sheet',
  sheet_delete: 'Xóa sheet',
  export_excel: 'Xuất Excel',
  export_png: 'Xuất PNG',
  export_pdf: 'Xuất PDF',
}

const PAGE_SIZE = 30

export default function ActivityLogPage() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterAction, setFilterAction] = useState('all')
  const [filterUser, setFilterUser] = useState('all')

  useEffect(() => {
    const q = query(
      collection(db, 'activity_logs'),
      orderBy('timestamp', 'desc'),
      limit(200)
    )
    const unsub = onSnapshot(q, (snap) => {
      setLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    return unsub
  }, [])

  const uniqueUsers = [...new Map(logs.map((l) => [l.uid, { uid: l.uid, email: l.email, displayName: l.displayName }])).values()]
  const uniqueActions = [...new Set(logs.map((l) => l.action))]

  const filtered = logs.filter((l) => {
    if (filterAction !== 'all' && l.action !== filterAction) return false
    if (filterUser !== 'all' && l.uid !== filterUser) return false
    return true
  })

  if (loading) return <div className="text-center py-10">Đang tải...</div>

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Nhật ký hoạt động</h1>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <select
          value={filterUser}
          onChange={(e) => setFilterUser(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">Tất cả người dùng</option>
          {uniqueUsers.map((u) => (
            <option key={u.uid} value={u.uid}>{u.displayName || u.email}</option>
          ))}
        </select>
        <select
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">Tất cả hành động</option>
          {uniqueActions.map((a) => (
            <option key={a} value={a}>{ACTION_LABELS[a] || a}</option>
          ))}
        </select>
        <span className="text-sm text-gray-500 self-center">{filtered.length} hoạt động</span>
      </div>

      {/* Log list */}
      {filtered.length === 0 ? (
        <div className="text-center py-10 text-gray-500">Chưa có hoạt động nào.</div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          {filtered.map((log, i) => (
            <div
              key={log.id}
              className={`flex items-start gap-3 px-4 py-3 ${i > 0 ? 'border-t' : ''} hover:bg-gray-50`}
            >
              {log.photoURL ? (
                <img src={log.photoURL} alt="" className="w-8 h-8 rounded-full shrink-0 mt-0.5" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gray-200 shrink-0 mt-0.5 flex items-center justify-center text-xs text-gray-500">
                  {(log.displayName || log.email || '?')[0]}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-gray-800">
                    {log.displayName || log.email}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${ACTION_COLORS[log.action] || 'bg-gray-100 text-gray-600'}`}>
                    {ACTION_LABELS[log.action] || log.action}
                  </span>
                  <span className="text-xs text-gray-400 ml-auto shrink-0">{timeAgo(log.timestamp)}</span>
                </div>
                {log.details && (
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{log.details}</p>
                )}
                <p className="text-xs text-gray-300 mt-0.5">{formatDate(log.timestamp)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
