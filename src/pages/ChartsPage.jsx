import { useState, useMemo } from 'react'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'
import { Bar, Line, Pie, Doughnut } from 'react-chartjs-2'
import { useCollection } from '../hooks/useFirestore'
import { useSheets, useSheetRows } from '../hooks/useFirestore'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Title, Tooltip, Legend)

const CHART_TYPES = ['bar', 'line', 'pie', 'doughnut']
const COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316']

const ChartComponent = { bar: Bar, line: Line, pie: Pie, doughnut: Doughnut }

function ChartBuilder({ dataSources }) {
  const [chartType, setChartType] = useState('bar')
  const [source, setSource] = useState('')
  const [labelField, setLabelField] = useState('')
  const [valueFields, setValueFields] = useState([])
  const [title, setTitle] = useState('')

  const selectedSource = dataSources.find((s) => s.name === source)
  const fields = selectedSource?.fields || []
  const rows = selectedSource?.data || []

  const chartData = useMemo(() => {
    if (!labelField || valueFields.length === 0 || rows.length === 0) return null
    return {
      labels: rows.map((r) => r[labelField] ?? ''),
      datasets: valueFields.map((f, i) => ({
        label: f,
        data: rows.map((r) => Number(r[f] || 0)),
        backgroundColor: COLORS[i % COLORS.length] + '99',
        borderColor: COLORS[i % COLORS.length],
        borderWidth: 1,
      })),
    }
  }, [labelField, valueFields, rows])

  const Comp = ChartComponent[chartType]

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nguồn dữ liệu</label>
          <select
            value={source}
            onChange={(e) => { setSource(e.target.value); setLabelField(''); setValueFields([]) }}
            className="w-full border rounded px-3 py-2 text-sm"
          >
            <option value="">Chọn...</option>
            {dataSources.map((s) => (
              <option key={s.name} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Loại biểu đồ</label>
          <select
            value={chartType}
            onChange={(e) => setChartType(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
          >
            {CHART_TYPES.map((t) => (
              <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Cột nhãn (label)</label>
          <select
            value={labelField}
            onChange={(e) => setLabelField(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
          >
            <option value="">Chọn...</option>
            {fields.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tiêu đề</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
            placeholder="Tiêu đề biểu đồ"
          />
        </div>
      </div>

      {fields.length > 0 && (
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">Cột giá trị (values)</label>
          <div className="flex flex-wrap gap-2">
            {fields.map((f) => (
              <label key={f} className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={valueFields.includes(f)}
                  onChange={(e) => {
                    if (e.target.checked) setValueFields([...valueFields, f])
                    else setValueFields(valueFields.filter((v) => v !== f))
                  }}
                />
                {f}
              </label>
            ))}
          </div>
        </div>
      )}

      {chartData && (
        <div className="max-w-2xl mx-auto">
          <Comp
            data={chartData}
            options={{
              responsive: true,
              plugins: { title: { display: !!title, text: title }, legend: { position: 'top' } },
            }}
          />
        </div>
      )}
    </div>
  )
}

export default function ChartsPage() {
  const { data: loans } = useCollection('loans')
  const { data: cashflow } = useCollection('cashflow')
  const { data: assets } = useCollection('assets')
  const { sheets } = useSheets()
  const [customSheetData, setCustomSheetData] = useState({})

  const dataSources = useMemo(() => {
    const sources = [
      {
        name: 'Vay nợ',
        fields: ['bankName', 'loanAmount', 'monthlyRate', 'annualRate', 'monthlyPrincipal', 'monthlyInterest', 'monthlyTotal', 'remainingBalance'],
        data: loans,
      },
      {
        name: 'Thu/Chi',
        fields: ['month', 'income', 'expense', 'balance'],
        data: cashflow,
      },
      {
        name: 'Tài sản',
        fields: ['name', 'category', 'value', 'status'],
        data: assets,
      },
    ]
    sheets.forEach((s) => {
      sources.push({
        name: `Sheet: ${s.name}`,
        fields: (s.columns || []).map((c) => c.name),
        data: customSheetData[s.id] || [],
      })
    })
    return sources
  }, [loans, cashflow, assets, sheets, customSheetData])

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Biểu đồ</h1>
      <ChartBuilder dataSources={dataSources} />
    </div>
  )
}
