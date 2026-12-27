import { fakePushedSource } from '@renderer/test/pushed-source'
import type { LanguageSnapshot } from '@shared/ipc'
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocale } from './useLocale'

describe('useLocale', () => {
  const language = fakePushedSource<LanguageSnapshot>()

  beforeEach(() => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['gl-ES'])
    window.api = { language } as unknown as typeof window.api
    document.documentElement.lang = 'en'
  })
  afterEach(() => vi.restoreAllMocks())

  it('declares the page in the language the app follows, at launch and when it changes', async () => {
    renderHook(() => useLocale())
    expect(document.documentElement).toHaveAttribute('lang', 'gl')

    await language.answer('es')
    expect(document.documentElement).toHaveAttribute('lang', 'es')

    language.push('en')
    expect(document.documentElement).toHaveAttribute('lang', 'en')
  })
})
