import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { initIo } from '@lib/io'
import { tauriIo } from '@lib/ioTauri'
import { AppStateProvider } from './AppState'
import { router } from './routes'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root is missing from index.html')

// The io adapter must be installed, and the home directory resolved, before
// any logic module runs: every path in src/lib is derived from it.
initIo(tauriIo).then(
  () =>
    createRoot(root).render(
      <AppStateProvider>
        <RouterProvider router={router} />
      </AppStateProvider>
    ),
  (error: unknown) => {
    root.textContent = `Could not reach the Tauri backend: ${String(error)}`
  }
)
