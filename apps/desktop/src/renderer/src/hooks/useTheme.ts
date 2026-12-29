import { useEffect } from 'react'
import { usePendingPushedState } from './usePendingPushedState'

export type Theme = 'light' | 'dark'

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/**
 * Follows the OS setting until main reports a saved theme (or, on a later launch, from the
 * first render), then follows that instead. The design system keys its dark palette on
 * [data-theme="dark"], and the @theme mapping in tokens.css is non-inline, so flipping this
 * attribute re-points every utility at runtime — no re-render of styles, no class churn on
 * individual elements.
 */
export function useTheme(): [Theme, () => void] {
  const [theme, change] = usePendingPushedState<Theme, null>(
    window.api.theme,
    systemTheme,
    (next) => window.api.theme.save(next),
    (pushed) => pushed === null,
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [theme])

  const toggleTheme = (): void => change((current) => (current === 'dark' ? 'light' : 'dark'))

  return [theme, toggleTheme]
}
