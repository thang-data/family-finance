import { useState } from 'react'

export default function DataTable({ columns, data, onAdd, onUpdate, onDelete, editable = true }) {
  const [editId, setEditId] = useState(null)
  const [editRow, setEditRow] = useState({})
  const [newRow, setNewRow] = useState({})
  const [showAdd, setShowAdd] = useState(false)

  const startEdit = (row) => {
    setEditId(row.id)
    setEditRow({ ...row })
  }

  const saveEdit = () => {
    const { id, createdAt, ...rest } = editRow
    onUpdate(editId, rest)
    setEditId(null)
  }

  const handleAdd = () => {
    onAdd(newRow)
    setNewRow({})
    setShowAdd(false)
  }

  const formatValue = (val, col) => {
    if (col.type === 'number' && val != null) {
      return Number(val).toLocaleString()
    }
    return val ?? ''
  }

  return (
    <div className="bg-white rounded-lg shadow overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 border-b">
            {columns.map((col) => (
              <th key={col.key} className="px-4 py-3 text-left font-medium text-gray-600">
                {col.label}
              </th>
            ))}
            {editable && <th className="px-4 py-3 w-24"></th>}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.id} className="border-b hover:bg-gray-50">
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3">
                  {editId === row.id ? (
                    <input
                      type={col.type || 'text'}
                      value={editRow[col.key] ?? ''}
                      onChange={(e) => setEditRow({ ...editRow, [col.key]: e.target.value })}
                      className="w-full border rounded px-2 py-1 text-sm"
                    />
                  ) : (
                    formatValue(row[col.key], col)
                  )}
                </td>
              ))}
              {editable && (
                <td className="px-4 py-3 flex gap-1">
                  {editId === row.id ? (
                    <>
                      <button onClick={saveEdit} className="text-green-600 hover:underline text-xs">Lưu</button>
                      <button onClick={() => setEditId(null)} className="text-gray-500 hover:underline text-xs">Hủy</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => startEdit(row)} className="text-blue-600 hover:underline text-xs">Sửa</button>
                      <button onClick={() => onDelete(row.id)} className="text-red-600 hover:underline text-xs">Xóa</button>
                    </>
                  )}
                </td>
              )}
            </tr>
          ))}
          {showAdd && (
            <tr className="border-b bg-blue-50">
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3">
                  <input
                    type={col.type || 'text'}
                    placeholder={col.label}
                    value={newRow[col.key] ?? ''}
                    onChange={(e) => setNewRow({ ...newRow, [col.key]: e.target.value })}
                    className="w-full border rounded px-2 py-1 text-sm"
                  />
                </td>
              ))}
              <td className="px-4 py-3 flex gap-1">
                <button onClick={handleAdd} className="text-green-600 hover:underline text-xs">Thêm</button>
                <button onClick={() => { setShowAdd(false); setNewRow({}) }} className="text-gray-500 hover:underline text-xs">Hủy</button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {editable && !showAdd && (
        <div className="p-3">
          <button
            onClick={() => setShowAdd(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700"
          >
            + Thêm mới
          </button>
        </div>
      )}
    </div>
  )
}
