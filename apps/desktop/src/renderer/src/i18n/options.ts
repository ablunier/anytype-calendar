import type { InitOptions } from 'i18next'
import en from './locales/en.json'
import es from './locales/es.json'
import gl from './locales/gl.json'

/** What the app and the component tests initialise i18next with alike, so both render the same copy. */
export const i18nOptions = {
  resources: {
    en: { translation: en },
    es: { translation: es },
    gl: { translation: gl },
  },
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
} satisfies InitOptions
