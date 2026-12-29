import type { LanguageSnapshot } from '@shared/ipc'
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocale } from './useLocale'

describe('useLocale', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['gl-ES'])
    document.documentElement.lang = 'en'
  })
  afterEach(() => vi.restoreAllMocks())

  it('declares the page in the saved language, and in the system one while there is none', () => {
    const { rerender } = renderHook((saved: LanguageSnapshot) => useLocale(saved), {
      initialProps: null as LanguageSnapshot,
    })
    expect(document.documentElement).toHaveAttribute('lang', 'gl')

    rerender('es')
    expect(document.documentElement).toHaveAttribute('lang', 'es')

    rerender(null)
    expect(document.documentElement).toHaveAttribute('lang', 'gl')
  })
})
