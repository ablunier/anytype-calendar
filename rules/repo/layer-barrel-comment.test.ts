// Convention: AGENTS.md, "Layer `index.ts` barrels keep their one-line comment stating what the layer
// may depend on." What the comment says stays a reviewer's call; that it is there is checked here.
import { expect, test } from 'vitest'
import { readRepoFile, trackedFiles } from '../support/repo'

const message = 'Open the layer index.ts with a comment stating what the layer may depend on. Convention: AGENTS.md'

const opensWithComment = (barrel: string) => /^\/\/ \S/.test(barrel)

test('reports a barrel that opens with code', () => {
  expect(opensWithComment("export * from './model/session'\n")).toBe(false)
  expect(opensWithComment("\n// Late.\nexport * from './model/session'\n")).toBe(false)
})

test('passes a barrel that opens with its comment', () => {
  expect(opensWithComment("// The pure center of the auth context.\nexport * from './model/session'\n")).toBe(true)
})

test.each(trackedFiles('packages/*/*/index.ts'))('%s', (path) => {
  expect(opensWithComment(readRepoFile(path)), `${path}: ${message}`).toBe(true)
})
