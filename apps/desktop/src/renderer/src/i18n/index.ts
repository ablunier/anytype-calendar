import { resolveLocale } from '@renderer/locale/locale'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { i18nOptions } from './options'

// Computed synchronously, ahead of the persisted preference `useLocale` later corrects (a
// no-op if this already agrees), so the very first paint never flashes English on a
// Spanish/Galician OS.
const initialLocale = resolveLocale(null, navigator.languages)

void i18n.use(initReactI18next).init({
  lng: initialLocale,
  ...i18nOptions,
})

export default i18n
