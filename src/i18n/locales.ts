import en from './messages/en'
import pseudo from './messages/pseudo'
import type { MessageId } from './ids'

export interface LocaleDef {
  code: string
  nativeName: string
  messages: Record<MessageId, string>
}

export const STORAGE_KEY = 'chameleon.locale'

const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV)

const REGISTERED: LocaleDef[] = [
  { code: 'en', nativeName: 'English', messages: en },
  ...(isDev ? [{ code: 'en-XA', nativeName: 'Pseudo (en-XA)', messages: pseudo }] : [])
]

export const LOCALES: readonly LocaleDef[] = REGISTERED

const findLocale = (code: string): LocaleDef | undefined => {
  return LOCALES.find((locale) => locale.code === code)
}

export const messagesFor = (code: string): Record<MessageId, string> => {
  return findLocale(code)?.messages ?? en
}

export const resolveLocale = (): string => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && findLocale(stored)) return stored
  } catch {
    // ignore
  }

  const system = typeof navigator === 'undefined' ? undefined : navigator.language
  if (system) {
    if (findLocale(system)) return system
    const base = system.split('-')[0]
    if (base && findLocale(base)) return base
  }

  return LOCALES[0]?.code ?? 'en'
}
