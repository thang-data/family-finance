import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/.netlify/functions/gold-price': {
        target: 'https://ngoctham.com',
        changeOrigin: true,
        rewrite: () => '/ajax/proxy_banggia.php',
      },
    },
  },
})
