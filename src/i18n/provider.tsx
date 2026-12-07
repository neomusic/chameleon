import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import { tryit } from 'radash'
import { IntlProvider } from 'react-intl'
import { STORAGE_KEY } from '@config/locale'
import { messagesFor, resolveLocale } from './locales'

interface LocaleContextValue {
  locale: string
  setLocale: (code: string) => void
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

export const useLocale = (): LocaleContextValue => {
  const value = useContext(LocaleContext)
  if (!value) throw new Error('useLocale() called outside I18nProvider')
  return value
}

export const I18nProvider = ({ children }: { children: ReactNode }): ReactNode => {
  const [locale, setLocaleState] = useState(resolveLocale)

  const setLocale = useCallback((code: string) => {
    setLocaleState(code)
    tryit(() => localStorage.setItem(STORAGE_KEY, code))()
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const value = useMemo<LocaleContextValue>(() => ({ locale, setLocale }), [locale, setLocale])

  return (
    <LocaleContext.Provider value={value}>
      <IntlProvider locale={locale} defaultLocale="en" messages={messagesFor(locale)}>
        {children}
      </IntlProvider>
    </LocaleContext.Provider>
  )
}
