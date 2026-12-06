import { createIntl, type IntlShape } from 'react-intl'
import { messagesFor } from './locales'

const cache = new Map<string, IntlShape>()

export const getIntl = (locale = 'en'): IntlShape => {
  const cached = cache.get(locale)
  if (cached) return cached

  const intl = createIntl({ locale, defaultLocale: 'en', messages: messagesFor(locale) })
  cache.set(locale, intl)
  return intl
}
