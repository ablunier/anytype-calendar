import en from '@renderer/i18n/locales/en.json'
import es from '@renderer/i18n/locales/es.json'
import gl from '@renderer/i18n/locales/gl.json'
import { i18nOptions } from '@renderer/i18n/options'
import type { Locale } from '@renderer/lib/locale'
import { type RenderOptions, type RenderResult, render } from '@testing-library/react'
import { type UserEvent, userEvent } from '@testing-library/user-event'
import { createInstance } from 'i18next'
import type { ReactElement, ReactNode } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'

function createI18n(locale: Locale) {
  const i18n = createInstance()
  // Initialised synchronously: the resources are inline, so no test waits on a backend.
  void i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, es: { translation: es }, gl: { translation: gl } },
    lng: locale,
    ...i18nOptions,
    initAsync: false,
  })
  return i18n
}

/**
 * Renders on `locale`, `en` unless said otherwise, so queries can use the visible copy, with a
 * user to drive it. `rerender` keeps the locale.
 */
export function renderWithI18n(
  ui: ReactElement,
  { locale = 'en' }: { locale?: Locale } = {},
): RenderResult & { user: UserEvent } {
  const i18n = createI18n(locale)
  const wrapper = ({ children }: { children: ReactNode }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
  // Typed without `queries`, so the overload that binds the default ones is the one picked.
  const options: Omit<RenderOptions, 'queries'> = { wrapper }
  return { user: userEvent.setup(), ...render(ui, options) }
}
