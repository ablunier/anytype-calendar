// Convention: AGENTS.md, "User-facing copy goes in every locale under
// `apps/desktop/src/renderer/src/i18n/locales/`".
import { expect, test } from 'vitest'
import { readRepoFile, trackedFiles } from '../support/repo'

const message = 'Add the key to every locale under apps/desktop/src/renderer/src/i18n/locales/. Convention: AGENTS.md'

interface Copy {
  [key: string]: string | Copy
}

const keysOf = (copy: Copy, prefix = ''): string[] =>
  Object.entries(copy).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : keysOf(value, `${prefix}${key}.`),
  )

function missingKeys(locales: Record<string, Copy>): string[] {
  const all = new Set(Object.values(locales).flatMap((copy) => keysOf(copy)))
  return Object.entries(locales).flatMap(([locale, copy]) => {
    const has = new Set(keysOf(copy))
    return [...all].filter((key) => !has.has(key)).map((key) => `${locale}: ${key}`)
  })
}

test('reports a key one locale lacks, nested or not', () => {
  expect(missingKeys({ en: { a: 'A', b: { c: 'C' } }, es: { a: 'A' } })).toEqual(['es: b.c'])
  expect(missingKeys({ en: { a: 'A' }, gl: { a: 'A', extra: 'E' } })).toEqual(['en: extra'])
})

test('passes locales with the same keys', () => {
  expect(missingKeys({ en: { a: 'A', b: { c: 'C' } }, es: { b: { c: 'Ce' }, a: 'Á' } })).toEqual([])
})

test('every locale of the app has every key', () => {
  const locales = Object.fromEntries(
    trackedFiles('apps/desktop/src/renderer/src/i18n/locales/*.json').map((path) => [
      path,
      JSON.parse(readRepoFile(path)) as Copy,
    ]),
  )
  expect(missingKeys(locales), message).toEqual([])
})
