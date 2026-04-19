import { Routes, Route, NavLink } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import LoginPage from './pages/LoginPage'
import LoanPage from './pages/LoanPage'
import CashFlowPage from './pages/CashFlowPage'
import AssetsPage from './pages/AssetsPage'
import CustomSheetsPage from './pages/CustomSheetsPage'
import ChartsPage from './pages/ChartsPage'
import DailyCashFlowPage from './pages/DailyCashFlowPage'
import ActivityLogPage from './pages/ActivityLogPage'

const navItems = [
  { to: '/', label: 'Vay nợ', icon: '🏦' },
  { to: '/daily', label: 'Hàng ngày', icon: '📅' },
  { to: '/cashflow', label: 'Thu/Chi', icon: '💰' },
  { to: '/assets', label: 'Tài sản', icon: '🏠' },
  { to: '/sheets', label: 'Bảng', icon: '📋' },
  { to: '/charts', label: 'Biểu đồ', icon: '📊' },
  { to: '/logs', label: 'Nhật ký', icon: '📝' },
]

function App() {
  const { user, loading, logout } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">Đang tải...</div>
      </div>
    )
  }

  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  if (!user && !isLocal) return <LoginPage />

  return (
    <div className="min-h-screen bg-gray-50 pb-16 md:pb-0">
      {/* Desktop top nav */}
      <nav className="hidden md:block bg-white shadow-sm border-b sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center h-14 gap-1">
            <span className="font-bold text-blue-600 mr-4 shrink-0">Quản lý Tài chính</span>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-md text-sm font-medium shrink-0 ${
                    isActive
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="ml-auto flex items-center gap-3">
              {user ? (
                <>
                  <img src={user.photoURL} alt="" className="w-7 h-7 rounded-full" />
                  <span className="text-xs text-gray-500 hidden lg:block">{user.displayName || user.email}</span>
                  <button onClick={logout} className="text-xs text-red-500 hover:underline">Đăng xuất</button>
                </>
              ) : (
                <span className="text-xs text-gray-400">Local mode</span>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile bottom tab bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg z-50 safe-bottom">
        <div className="flex items-center justify-around h-14">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center flex-1 h-full text-xs ${
                  isActive ? 'text-blue-600' : 'text-gray-500'
                }`
              }
            >
              <span className="text-lg leading-none">{item.icon}</span>
              <span className="mt-0.5">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Mobile top bar with user info */}
      <div className="md:hidden bg-white border-b px-3 py-2 flex items-center justify-between">
        <span className="font-bold text-blue-600 text-sm">Quản lý Tài chính</span>
        {user && (
          <div className="flex items-center gap-2">
            <img src={user.photoURL} alt="" className="w-6 h-6 rounded-full" />
            <button onClick={logout} className="text-xs text-red-500">Thoát</button>
          </div>
        )}
      </div>

      <main className="max-w-7xl mx-auto px-3 md:px-4 py-4 md:py-6">
        <Routes>
          <Route path="/" element={<LoanPage />} />
          <Route path="/daily" element={<DailyCashFlowPage />} />
          <Route path="/cashflow" element={<CashFlowPage />} />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/sheets" element={<CustomSheetsPage />} />
          <Route path="/charts" element={<ChartsPage />} />
          <Route path="/logs" element={<ActivityLogPage />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
