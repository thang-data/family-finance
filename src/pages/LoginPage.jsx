import { useAuth } from '../hooks/useAuth'
import { signInWithRedirect } from 'firebase/auth'
import { auth, googleProvider } from '../firebase'

export default function LoginPage() {
  const { login } = useAuth()

  const handleLogin = async () => {
    try {
      await login()
    } catch (err) {
      console.error('Login error:', err)
      // Last resort: direct redirect
      try {
        await signInWithRedirect(auth, googleProvider)
      } catch (e) {
        alert('Lỗi đăng nhập: ' + e.message)
      }
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm w-full text-center">
        <div className="text-5xl mb-4">💰</div>
        <h1 className="text-2xl font-bold text-gray-800 mb-2">Quản lý Tài chính</h1>
        <p className="text-gray-500 text-sm mb-8">Đăng nhập để quản lý vay nợ, thu chi, tài sản gia đình</p>
        <button
          onClick={handleLogin}
          className="w-full flex items-center justify-center gap-3 bg-white border-2 border-gray-200 rounded-xl px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
          </svg>
          Đăng nhập bằng Google
        </button>
      </div>
    </div>
  )
}
