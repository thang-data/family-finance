import { useState } from 'react'
import { useSheets, useSheetRows } from '../hooks/useFirestore'
import DataTable from '../components/DataTable'

function SheetView({ sheet, onBack, onDeleteSheet }) {
  const { rows, loading, addRow, updateRow, deleteRow } = useSheetRows(sheet.id)
  const columns = (sheet.columns || []).map((col) => ({
    key: col.name,
    label: col.name,
    type: col.type || 'text',
  }))

  if (loading) return <div className="text-center py-10">Đang tải...</div>

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <button onClick={onBack} className="text-blue-600 hover:underline text-sm">&larr; Quay lại</button>
        <h2 className="text-xl font-bold">{sheet.name}</h2>
        <button
          onClick={() => { onDeleteSheet(sheet.id); onBack() }}
          className="ml-auto text-red-600 hover:underline text-sm"
        >
          Xóa sheet
        </button>
      </div>
      <DataTable columns={columns} data={rows} onAdd={addRow} onUpdate={updateRow} onDelete={deleteRow} />
    </div>
  )
}

function CreateSheetForm({ onCreate, onCancel }) {
  const [name, setName] = useState('')
  const [cols, setCols] = useState([{ name: '', type: 'text' }])

  const addCol = () => setCols([...cols, { name: '', type: 'text' }])
  const removeCol = (i) => setCols(cols.filter((_, idx) => idx !== i))
  const updateCol = (i, field, val) => {
    const next = [...cols]
    next[i] = { ...next[i], [field]: val }
    setCols(next)
  }

  const handleCreate = () => {
    if (!name.trim()) return
    const validCols = cols.filter((c) => c.name.trim())
    if (validCols.length === 0) return
    onCreate({ name, columns: validCols })
  }

  return (
    <div className="bg-white rounded-lg shadow p-6 max-w-lg">
      <h2 className="text-lg font-bold mb-4">Tạo sheet mới</h2>
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">Tên sheet</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full border rounded px-3 py-2 text-sm"
          placeholder="VD: Chi phí hàng ngày"
        />
      </div>
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">Các cột</label>
        {cols.map((col, i) => (
          <div key={i} className="flex gap-2 mb-2">
            <input
              value={col.name}
              onChange={(e) => updateCol(i, 'name', e.target.value)}
              className="flex-1 border rounded px-3 py-2 text-sm"
              placeholder="Tên cột"
            />
            <select
              value={col.type}
              onChange={(e) => updateCol(i, 'type', e.target.value)}
              className="border rounded px-3 py-2 text-sm"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
            </select>
            {cols.length > 1 && (
              <button onClick={() => removeCol(i)} className="text-red-500 text-sm">X</button>
            )}
          </div>
        ))}
        <button onClick={addCol} className="text-blue-600 text-sm hover:underline">+ Thêm cột</button>
      </div>
      <div className="flex gap-2">
        <button onClick={handleCreate} className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700">
          Tạo
        </button>
        <button onClick={onCancel} className="bg-gray-200 text-gray-700 px-4 py-2 rounded text-sm hover:bg-gray-300">
          Hủy
        </button>
      </div>
    </div>
  )
}

export default function CustomSheetsPage() {
  const { sheets, loading, addSheet, deleteSheet } = useSheets()
  const [activeSheet, setActiveSheet] = useState(null)
  const [creating, setCreating] = useState(false)

  if (loading) return <div className="text-center py-10">Đang tải...</div>

  if (activeSheet) {
    const sheet = sheets.find((s) => s.id === activeSheet)
    if (!sheet) return <div className="text-center py-10">Không tìm thấy sheet</div>
    return <SheetView sheet={sheet} onBack={() => setActiveSheet(null)} onDeleteSheet={deleteSheet} />
  }

  if (creating) {
    return (
      <CreateSheetForm
        onCreate={(data) => { addSheet(data); setCreating(false) }}
        onCancel={() => setCreating(false)}
      />
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Bảng tùy chỉnh</h1>
        <button
          onClick={() => setCreating(true)}
          className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700"
        >
          + Tạo sheet mới
        </button>
      </div>

      {sheets.length === 0 ? (
        <div className="text-center py-10 text-gray-500">
          Chưa có sheet nào. Hãy tạo sheet mới!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sheets.map((sheet) => (
            <div
              key={sheet.id}
              onClick={() => setActiveSheet(sheet.id)}
              className="bg-white rounded-lg shadow p-4 cursor-pointer hover:shadow-md transition-shadow"
            >
              <h3 className="font-bold text-lg">{sheet.name}</h3>
              <p className="text-sm text-gray-500 mt-1">
                {(sheet.columns || []).map((c) => c.name).join(', ')}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
