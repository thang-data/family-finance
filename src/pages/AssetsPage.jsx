import { useState, useMemo, useEffect } from 'react'
import { collection, doc, addDoc, setDoc, deleteDoc, onSnapshot, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { logActivity } from '../utils/activityLog'

function fmt(n) {
  return Number(n || 0).toLocaleString('vi-VN')
}

const ASSET_CATEGORIES = [
  { value: 'real_estate', label: 'Bất động sản' },
  { value: 'vehicle', label: 'Xe cộ' },
  { value: 'electronics', label: 'Điện tử / Máy móc' },
  { value: 'furniture', label: 'Nội thất' },
  { value: 'gold', label: 'Vàng' },
  { value: 'jewelry', label: 'Trang sức' },
  { value: 'investment', label: 'Đầu tư / Chứng khoán' },
  { value: 'savings', label: 'Tiền tiết kiệm' },
  { value: 'business', label: 'Kinh doanh' },
  { value: 'land', label: 'Đất đai' },
  { value: 'other', label: 'Khác' },
]

const STATUSES = [
  { value: 'active', label: 'Đang sử dụng' },
  { value: 'stored', label: 'Cất giữ' },
  { value: 'rented', label: 'Cho thuê' },
  { value: 'sold', label: 'Đã bán' },
  { value: 'broken', label: 'Hỏng' },
]

async function fetchAllGoldPrices() {
  const urls = [
    '/.netlify/functions/gold-price',
    'https://ngoctham.com/ajax/proxy_banggia.php',
  ]
  for (const url of urls) {
    try {
      const res = await fetch(url)
      if (!res.ok) continue
      const data = await res.json()
      const items = data?.chitiet || []
      if (items.length === 0) continue
      // Parse all gold types
      const prices = items.map((item) => ({
        name: item.loaivang,
        buy: Number(String(item.giamua).replace(/[.,]/g, '')),  // giá tiệm mua = giá bạn bán
        sell: Number(String(item.giaban).replace(/[.,]/g, '')), // giá tiệm bán = giá bạn mua
      })).filter((p) => p.buy > 0)
      if (prices.length > 0) return prices
    } catch (err) {
      console.warn('Gold price fetch failed:', url, err.message)
    }
  }
  return []
}

const GOLD_TYPE_OPTIONS = [
  { value: '999.9', label: 'Nhẫn 999.9' },
  { value: '999.9_ta', label: 'Vàng Ta 999.9' },
  { value: '990', label: 'Vàng Ta 990' },
  { value: '750', label: 'Vàng 18K 750' },
  { value: '750_trang', label: 'Vàng Trắng AU750' },
  { value: 'sjc', label: 'Vàng Miếng SJC' },
]

function matchGoldPrice(goldType, allPrices) {
  if (!allPrices || allPrices.length === 0) return null
  const map = {
    '999.9': (p) => p.name.includes('Nhẫn') && p.name.includes('999.9'),
    '999.9_ta': (p) => p.name.includes('Ta') && p.name.includes('999.9'),
    '990': (p) => p.name.includes('990') && !p.name.includes('999'),
    '750': (p) => p.name.includes('750') && !p.name.includes('Trắng'),
    '750_trang': (p) => p.name.includes('Trắng') || p.name.includes('AU750'),
    'sjc': (p) => p.name.includes('SJC') || p.name.includes('Miếng'),
  }
  const matcher = map[goldType]
  if (!matcher) return allPrices[0]
  return allPrices.find(matcher) || null
}

function AssetForm({ asset, onSave, onCancel, allGoldPrices }) {
  const [form, setForm] = useState({
    name: asset?.name || '',
    category: asset?.category || 'other',
    value: asset?.value || '',
    quantity: asset?.quantity || '',
    unit: asset?.unit || 'chi',
    goldType: asset?.goldType || '999.9',
    purchaseDate: asset?.purchaseDate || '',
    location: asset?.location || '',
    status: asset?.status || 'active',
    note: asset?.note || '',
  })
  const [saving, setSaving] = useState(false)

  const update = (field, value) => setForm((p) => ({ ...p, [field]: value }))

  const isGold = form.category === 'gold'

  const matchedPrice = useMemo(() => {
    if (!isGold) return null
    return matchGoldPrice(form.goldType, allGoldPrices)
  }, [isGold, form.goldType, allGoldPrices])

  const goldPricePerChi = matchedPrice?.buy || 0

  // Auto calc gold value
  const goldValue = useMemo(() => {
    if (!isGold || !goldPricePerChi || !form.quantity) return null
    const qty = Number(form.quantity) || 0
    if (form.unit === 'chi') return Math.round(qty * goldPricePerChi)
    if (form.unit === 'luong') return Math.round(qty * goldPricePerChi * 10)
    return null
  }, [isGold, goldPricePerChi, form.quantity, form.unit])

  const handleSave = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      const saveData = { ...form }
      if (isGold && goldValue) {
        saveData.value = String(goldValue)
        saveData.goldPricePerChi = goldPricePerChi
      }
      await onSave(saveData)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow p-6 mb-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tên tài sản</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="VD: Căn hộ Vinhomes"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Loại tài sản</label>
          <select
            value={form.category}
            onChange={(e) => update('category', e.target.value)}
            className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
          >
            {ASSET_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {isGold ? (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Loại vàng</label>
              <select
                value={form.goldType}
                onChange={(e) => update('goldType', e.target.value)}
                className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-yellow-500"
              >
                {GOLD_TYPE_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>{g.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Số lượng</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.1"
                  value={form.quantity}
                  onChange={(e) => update('quantity', e.target.value)}
                  className="flex-1 border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-yellow-500"
                  placeholder="VD: 5"
                />
                <select
                  value={form.unit}
                  onChange={(e) => update('unit', e.target.value)}
                  className="border rounded-lg px-3 py-3 text-sm focus:ring-2 focus:ring-yellow-500"
                >
                  <option value="chi">Chỉ</option>
                  <option value="luong">Lượng</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Giá bán ra ({matchedPrice?.name || 'Đang tải...'})</label>
              <div className="w-full border rounded-lg px-4 py-3 text-sm bg-yellow-50 text-yellow-800 font-medium">
                {goldPricePerChi ? `${fmt(goldPricePerChi)} /chỉ · ${fmt(goldPricePerChi * 10)} /lượng` : 'Đang tải...'}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Giá trị hiện tại (VND)</label>
              <div className="w-full border rounded-lg px-4 py-3 text-sm bg-green-50 text-green-700 font-bold">
                {goldValue ? `${fmt(goldValue)} VND` : 'Nhập số lượng...'}
              </div>
            </div>
          </>
        ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Giá trị (VND)</label>
            <input
              type="number"
              value={form.value}
              onChange={(e) => update('value', e.target.value)}
              className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
              placeholder="VD: 2000000000"
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Ngày mua</label>
          <input
            type="date"
            value={form.purchaseDate}
            onChange={(e) => update('purchaseDate', e.target.value)}
            className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Vị trí</label>
          <input
            type="text"
            value={form.location}
            onChange={(e) => update('location', e.target.value)}
            className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="VD: Quận 9, TP.HCM"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Trạng thái</label>
          <select
            value={form.status}
            onChange={(e) => update('status', e.target.value)}
            className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">Ghi chú</label>
        <input
          type="text"
          value={form.note}
          onChange={(e) => update('note', e.target.value)}
          className="w-full border rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500"
          placeholder="Ghi chú..."
        />
      </div>
      <div className="flex gap-2">
        <button
          onClick={handleSave}
          disabled={saving || !form.name.trim()}
          className={`px-6 py-2 rounded-lg text-sm font-medium text-white ${
            saving || !form.name.trim() ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {saving ? 'Đang lưu...' : 'Lưu'}
        </button>
        {onCancel && (
          <button onClick={onCancel} className="px-4 py-2 rounded-lg text-sm text-gray-600 border hover:bg-gray-50">
            Hủy
          </button>
        )}
      </div>
    </div>
  )
}

export default function AssetsPage() {
  const [assets, setAssets] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editId, setEditId] = useState(null)
  const [filterCategory, setFilterCategory] = useState('all')
  const [allGoldPrices, setAllGoldPrices] = useState([])
  const [goldUpdating, setGoldUpdating] = useState(false)

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'assets'), (snap) => {
      setAssets(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    return unsub
  }, [])

  // Fetch gold prices on load
  useEffect(() => {
    fetchAllGoldPrices().then((prices) => {
      if (prices.length > 0) setAllGoldPrices(prices)
    })
  }, [])

  // Auto-update gold assets when gold prices are fetched
  useEffect(() => {
    if (allGoldPrices.length === 0 || goldUpdating) return
    const goldAssets = assets.filter((a) => a.category === 'gold' && a.quantity)
    if (goldAssets.length === 0) return

    const calcGoldValue = (a) => {
      const matched = matchGoldPrice(a.goldType || '999.9', allGoldPrices)
      if (!matched) return 0
      const qty = Number(a.quantity) || 0
      const unit = a.unit || 'chi'
      return unit === 'luong' ? Math.round(qty * matched.buy * 10) : Math.round(qty * matched.buy)
    }

    const needsUpdate = goldAssets.some((a) => String(calcGoldValue(a)) !== String(a.value))
    if (!needsUpdate) return

    setGoldUpdating(true)
    Promise.all(
      goldAssets.map((a) => {
        const matched = matchGoldPrice(a.goldType || '999.9', allGoldPrices)
        return updateDoc(doc(db, 'assets', a.id), {
          value: String(calcGoldValue(a)),
          goldPricePerChi: matched?.buy || 0,
          goldUpdatedAt: Date.now(),
        })
      })
    ).then(() => setGoldUpdating(false))
  }, [allGoldPrices, assets, goldUpdating])

  const handleAdd = async (form) => {
    await addDoc(collection(db, 'assets'), { ...form, createdAt: Date.now() })
    setShowAdd(false)
    logActivity('asset_add', form.name)
  }

  const handleUpdate = async (form) => {
    await setDoc(doc(db, 'assets', editId), { ...form, updatedAt: Date.now() }, { merge: true })
    setEditId(null)
    logActivity('asset_update', form.name)
  }

  const handleDelete = async (id) => {
    if (!confirm('Xóa tài sản này?')) return
    const name = assets.find((a) => a.id === id)?.name || id
    await deleteDoc(doc(db, 'assets', id))
    if (editId === id) setEditId(null)
    logActivity('asset_delete', name)
  }

  const filtered = useMemo(() => {
    if (filterCategory === 'all') return assets
    return assets.filter((a) => a.category === filterCategory)
  }, [assets, filterCategory])

  const totalValue = useMemo(
    () => filtered.reduce((sum, a) => sum + Number(a.value || 0), 0),
    [filtered]
  )

  const categoryTotals = useMemo(() => {
    const map = {}
    for (const a of assets) {
      const cat = a.category || 'other'
      if (!map[cat]) map[cat] = { count: 0, value: 0 }
      map[cat].count++
      map[cat].value += Number(a.value || 0)
    }
    return map
  }, [assets])

  const getCategoryLabel = (val) => ASSET_CATEGORIES.find((c) => c.value === val)?.label || val
  const getStatusLabel = (val) => STATUSES.find((s) => s.value === val)?.label || val

  if (loading) return <div className="text-center py-10">Đang tải...</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Tài sản</h1>
        <button
          onClick={() => { setShowAdd(true); setEditId(null) }}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          + Thêm tài sản
        </button>
      </div>

      {/* Gold price banner */}
      {allGoldPrices.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-yellow-700 font-medium">Giá vàng hôm nay (bán ra)</span>
            {goldUpdating && <span className="text-xs text-yellow-600">Đang cập nhật...</span>}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {allGoldPrices.map((p, i) => (
              <div key={i} className="bg-white rounded px-3 py-2 text-xs">
                <div className="font-medium text-gray-700">{p.name}</div>
                <div className="text-yellow-800 font-bold">{fmt(p.buy)}/chỉ</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter by category */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Lọc theo loại</label>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterCategory === 'all' ? 'bg-blue-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-50'
            }`}
          >
            Tất cả ({assets.length})
          </button>
          {ASSET_CATEGORIES.filter((c) => categoryTotals[c.value]).map((c) => (
            <button
              key={c.value}
              onClick={() => setFilterCategory(c.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterCategory === c.value ? 'bg-blue-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-50'
              }`}
            >
              {c.label} ({categoryTotals[c.value].count})
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 mb-6">
        {ASSET_CATEGORIES.filter((c) => categoryTotals[c.value]).map((c) => (
          <div
            key={c.value}
            className={`rounded-lg shadow p-3 ${
              c.value === 'gold' ? 'bg-yellow-50' : 'bg-white'
            }`}
          >
            <div className="text-xs text-gray-500">{c.label}</div>
            <div className={`text-sm font-bold ${c.value === 'gold' ? 'text-yellow-700' : 'text-green-700'}`}>
              {fmt(categoryTotals[c.value].value)}
            </div>
            <div className="text-xs text-gray-400">{categoryTotals[c.value].count} tài sản</div>
          </div>
        ))}
      </div>

      {/* Total */}
      <div className="bg-green-50 rounded-lg shadow p-4 mb-6">
        <div className="text-sm text-gray-500">
          Tổng giá trị {filterCategory !== 'all' ? getCategoryLabel(filterCategory) : 'tất cả tài sản'}
        </div>
        <div className="text-xl font-bold text-green-600">{fmt(totalValue)} VND</div>
      </div>

      {/* Add form */}
      {showAdd && (
        <AssetForm onSave={handleAdd} onCancel={() => setShowAdd(false)} allGoldPrices={allGoldPrices} />
      )}

      {/* Edit form */}
      {editId && (
        <AssetForm
          key={editId}
          asset={assets.find((a) => a.id === editId)}
          onSave={handleUpdate}
          onCancel={() => setEditId(null)}
          allGoldPrices={allGoldPrices}
        />
      )}

      {/* Asset list */}
      {filtered.length === 0 ? (
        <div className="text-center py-10 text-gray-500">
          {assets.length === 0 ? 'Chưa có tài sản nào.' : 'Không có tài sản trong danh mục này.'}
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b">
                <th className="px-4 py-3 text-left font-medium text-gray-600">Tên</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Loại</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Giá trị</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Chi tiết</th>
                <th className="px-4 py-3 text-center font-medium text-gray-600">Trạng thái</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Ghi chú</th>
                <th className="px-4 py-3 w-24"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id} className={`border-b hover:bg-gray-50 ${a.category === 'gold' ? 'bg-yellow-50/50' : ''}`}>
                  <td className="px-4 py-3 font-medium">{a.name}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded text-xs ${
                      a.category === 'gold' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {getCategoryLabel(a.category)}
                    </span>
                  </td>
                  <td className={`px-4 py-3 text-right font-medium ${a.category === 'gold' ? 'text-yellow-700' : 'text-green-700'}`}>
                    {fmt(a.value)}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {a.category === 'gold' && a.quantity ? (
                      <span>{GOLD_TYPE_OPTIONS.find((g) => g.value === a.goldType)?.label || 'Vàng 999.9'} · {a.quantity} {a.unit === 'luong' ? 'lượng' : 'chỉ'}</span>
                    ) : (
                      <span>{a.purchaseDate || '-'} · {a.location || '-'}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs ${
                      a.status === 'active' ? 'bg-green-100 text-green-700' :
                      a.status === 'rented' ? 'bg-blue-100 text-blue-700' :
                      a.status === 'sold' ? 'bg-gray-100 text-gray-500' :
                      a.status === 'broken' ? 'bg-red-100 text-red-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {getStatusLabel(a.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{a.note || '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button onClick={() => { setEditId(a.id); setShowAdd(false) }} className="text-blue-600 hover:underline text-xs">Sửa</button>
                      <button onClick={() => handleDelete(a.id)} className="text-red-600 hover:underline text-xs">Xóa</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
