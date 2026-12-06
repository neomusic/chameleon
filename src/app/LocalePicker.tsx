import type { ReactNode } from 'react'
import { useLocale } from '@i18n/provider'
import { LOCALES } from '@i18n/locales'

export const LocalePicker = (): ReactNode => {
  const { locale, setLocale } = useLocale()
  if (LOCALES.length < 2) return null

  return (
    <select
      className="locale-picker"
      aria-label="Language"
      value={locale}
      onChange={(event) => setLocale(event.target.value)}
    >
      {LOCALES.map((candidate) => (
        <option key={candidate.code} value={candidate.code}>
          {candidate.nativeName}
        </option>
      ))}
    </select>
  )
}
