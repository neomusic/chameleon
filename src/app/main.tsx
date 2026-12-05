import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { getIntl } from '@i18n/intl'
import { I18nProvider } from '@i18n/provider'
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
      <I18nProvider>
        <AppStateProvider>
          <RouterProvider router={router} />
        </AppStateProvider>
      </I18nProvider>
    ),
  (error: unknown) => {
    // The provider isn't mounted yet, so this is formatted with the
    // non-React getIntl() instead of useIntl()/formatMsg.
    root.textContent = getIntl().formatMessage(
      { id: 'error.backendUnreachable' },
      { message: String(error) }
    )
  }
)
