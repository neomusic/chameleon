import { createRoot } from 'react-dom/client'
import { initIo } from '@lib/io'
import { tauriIo } from '@lib/ioTauri'
import { App } from './App'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root is missing from index.html')

/**
 * The adapter has to be installed, and the home directory resolved, before any
 * logic module runs: paths are derived from it. Everything else waits on this.
 */
initIo(tauriIo).then(
  () => createRoot(root).render(<App />),
  (error: unknown) => {
    root.textContent = `Could not reach the Tauri backend: ${String(error)}`
  }
)
