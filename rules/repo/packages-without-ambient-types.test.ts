// Convention: AGENTS.md, "`types: []` covers each context: inject platform capabilities (`fetch`,
// timers, `console`) from the composition root."
import { expect, test } from 'vitest'
import { parseJsonc, readRepoFile, trackedFiles } from '../support/repo'

const message =
  'Keep "types": [] in the package tsconfig, so no layer sees fetch, timers or console: inject a platform capability from the composition root. Convention: AGENTS.md'

function ambientTypesOf(tsconfig: string): unknown {
  return (parseJsonc(tsconfig) as { compilerOptions?: { types?: unknown } }).compilerOptions?.types
}

const breaks = (tsconfig: string) => {
  const types = ambientTypesOf(tsconfig)
  return !Array.isArray(types) || types.length > 0
}

test('reports a package tsconfig that leaves types out or lists one', () => {
  expect(breaks('{ "compilerOptions": { "rootDir": "." } }')).toBe(true)
  expect(breaks('{ "compilerOptions": { "types": ["node"] } }')).toBe(true)
})

test('passes an empty types list, comments and all', () => {
  expect(breaks('{\n  // No ambient type packages.\n  "compilerOptions": { "types": [] },\n}')).toBe(false)
})

test.each(trackedFiles('packages/*/tsconfig.json'))('%s', (path) => {
  expect(breaks(readRepoFile(path)), `${path}: ${message}`).toBe(false)
})
