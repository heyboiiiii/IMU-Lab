import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_DEVICE_ORIGIN
  return {
    plugins: [react()],
    base: '/',
    server: {
      proxy: target
        ? {
            '/api': { target, changeOrigin: true },
            '/ws': { target, ws: true, changeOrigin: true },
          }
        : undefined,
    },
    build: {
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[hash:8].js',
          chunkFileNames: 'assets/[hash:8].js',
          assetFileNames: 'assets/[hash:8][extname]',
        },
      },
    },
    test: {
      environment: 'jsdom',
      restoreMocks: true,
    },
  }
})
