import { afterEach, describe, expect, test, vi } from 'vitest'

describe('formatNumber', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  test("writes a number the locale's way", async () => {
    const { formatNumber } = await import('./format-number')
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5')
    expect(formatNumber(1234.5, 'es')).toBe(new Intl.NumberFormat('es').format(1234.5))
  })

  // Electron's Chromium ICU has no `gl` number data, unlike Node's, so it has to be faked.
  test('matches real Intl Galician separators where Intl carries no gl', async () => {
    vi.spyOn(Intl.NumberFormat, 'supportedLocalesOf').mockReturnValue([])
    vi.resetModules()
    const { formatNumber } = await import('./format-number')
    for (const value of [1234567.891, 1234.5, 999, -0.25]) {
      expect(formatNumber(value, 'gl')).toBe(new Intl.NumberFormat('gl').format(value))
    }
  })
})
