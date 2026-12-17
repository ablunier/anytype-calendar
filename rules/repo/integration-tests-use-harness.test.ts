// Convention: docs/testing.md, "A test file calls `setUpCalendarHarness()` at its top."
import { expect, test } from 'vitest'
import { readRepoFile, trackedFiles } from '../support/repo'

const message =
  'Call setUpCalendarHarness() at the top of the file (const { launch } = setUpCalendarHarness()), so each test gets its own userData and the fake Anytype. Convention: docs/testing.md'

// At the top means at the file's top level, so unindented.
const callsHarnessAtTop = (source: string) => /^(?:const .+ = )?setUpCalendarHarness\(\)/m.test(source)

test('reports a file that never calls it, or calls it inside a test', () => {
  expect(callsHarnessAtTop("test('signs in', () => {})\n")).toBe(false)
  expect(callsHarnessAtTop("test('signs in', () => {\n  const { launch } = setUpCalendarHarness()\n})\n")).toBe(false)
})

test('passes a call at the top of the file', () => {
  expect(callsHarnessAtTop('const { launch } = setUpCalendarHarness()\n')).toBe(true)
  expect(callsHarnessAtTop('setUpCalendarHarness()\n')).toBe(true)
})

test.each(trackedFiles('apps/desktop/src/main/**/*.integration.test.ts'))('%s', (path) => {
  expect(callsHarnessAtTop(readRepoFile(path)), `${path}: ${message}`).toBe(true)
})
