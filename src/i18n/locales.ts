import { tryit } from 'radash'
import { LOCALES, STORAGE_KEY } from '@config/locale'
import type { LocaleDef } from '@models/locale'
import type { MessageId } from './ids'
import en from './messages/en'

const findLocale = (code: string): LocaleDef | undefined => {
  return LOCALES.find((locale) => locale.code === code)
}

export const messagesFor = (code: string): Record<MessageId, string> => {
  return findLocale(code)?.messages ?? en
}

export const resolveLocale = (): string => {
  const [, stored] = tryit(() => localStorage.getItem(STORAGE_KEY))()
  if (stored && findLocale(stored)) return stored

  const system = typeof navigator === 'undefined' ? undefined : navigator.language
  if (system) {
    if (findLocale(system)) return system
    const base = system.split('-')[0]
    if (base && findLocale(base)) return base
  }

  return LOCALES[0]?.code ?? 'en'
}
