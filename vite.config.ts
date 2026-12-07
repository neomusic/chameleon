import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': resolve(import.meta.dirname, 'src/shared'),
      '@lib': resolve(import.meta.dirname, 'src/lib'),
      '@i18n': resolve(import.meta.dirname, 'src/i18n'),
      '@models': resolve(import.meta.dirname, 'src/types'),
      '@config': resolve(import.meta.dirname, 'src/config')
    }
  },
  // Tauri drives the dev server, so the port has to be fixed and failing to
  // get it should be an error rather than a silent move to another port.
  server: { port: 5173, strictPort: true },
  build: { target: 'safari15', outDir: 'dist', emptyOutDir: true },
  clearScreen: false
})
