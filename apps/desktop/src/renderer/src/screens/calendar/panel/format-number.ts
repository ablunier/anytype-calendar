const localeSupport = new Map<string, boolean>()

/**
 * As Galician writes it: `.` between thousands, from four digits up, and `,` before decimals.
 * Chromium carries no Galician number data either, so it is spelled out from English's.
 */
export function formatNumber(value: number, locale: string): string {
  if (!usesGalicianNumberFallback(locale)) return new Intl.NumberFormat(locale).format(value)
  return new Intl.NumberFormat('en').format(value).replace(/[,.]/g, (mark) => (mark === ',' ? '.' : ','))
}

function usesGalicianNumberFallback(locale: string): boolean {
  if (locale !== 'gl') return false
  let supported = localeSupport.get(locale)
  if (supported === undefined) {
    supported = Intl.NumberFormat.supportedLocalesOf([locale]).length > 0
    localeSupport.set(locale, supported)
  }
  return !supported
}
