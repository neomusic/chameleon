import type { LocaleDef } from '@models/locale'
import en from '../i18n/messages/en'

export const STORAGE_KEY = 'chameleon.locale'

export const LOCALES: readonly LocaleDef[] = [{ code: 'en', nativeName: 'English', messages: en }]
