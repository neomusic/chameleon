import en from './messages/en'
import type { MessageId } from './ids'

export interface LocaleDef {
  code: string
  nativeName: string
  messages: Record<MessageId, string>
}

export const STORAGE_KEY = 'chameleon.locale'

const REGISTERED: LocaleDef[] = [{ code: 'en', nativeName: 'English', messages: en }]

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
