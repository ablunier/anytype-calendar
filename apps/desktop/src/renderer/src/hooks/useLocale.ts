import i18n from '@renderer/i18n'
import { resolveLocale } from '@renderer/locale/locale'
import type { LanguageSnapshot } from '@shared/ipc'
import { useEffect } from 'react'

/** Null follows the OS language, which needs a value here: unlike the OS theme, CSS cannot read it. */
export function useLocale(saved: LanguageSnapshot): void {
  const locale = resolveLocale(saved, navigator.languages)

  useEffect(() => {
    void i18n.changeLanguage(locale)
    document.documentElement.lang = locale
  }, [locale])
}
