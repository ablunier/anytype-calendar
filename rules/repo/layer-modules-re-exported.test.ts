// Convention: AGENTS.md, "Add modules under their role or technology folder and re-export them from
// the layer's `index.ts`."
import { expect, test } from 'vitest'
import { readRepoFile, trackedFiles } from '../support/repo'

const message = "Re-export the module from its layer's index.ts (export * from './model/x'). Convention: AGENTS.md"

// Modules that were not re-exported the day this rule arrived. It only shrinks: re-export one and
// remove it here.
const baseline = ['packages/auth/infrastructure/anytype/anytype-grant.ts']

function notReExported(path: string, barrel: string): boolean {
  const module = /^packages\/[^/]+\/[^/]+\/(.+)\.ts$/.exec(path)?.[1]
  if (!module || module === 'index') return false
  const from = new RegExp(`^export [^\\n]*from '\\./${module.replace(/[.-]/g, '\\$&')}'$`, 'm')
  return !from.test(barrel)
}

const barrelOf = (path: string) => readRepoFile(`${path.split('/').slice(0, 3).join('/')}/index.ts`)

test('reports a module its barrel does not re-export', () => {
  expect(notReExported('packages/auth/domain/model/session.ts', "export * from './model/access'\n")).toBe(true)
  expect(notReExported('packages/auth/domain/model/session.ts', "// export * from './model/session'\n")).toBe(true)
})

test('passes a module re-exported whole or by name, and the barrel itself', () => {
  expect(notReExported('packages/auth/domain/model/session.ts', "export * from './model/session'\n")).toBe(false)
  const named = "export { authSession, type AuthSession } from './model/session'\n"
  expect(notReExported('packages/auth/domain/model/session.ts', named)).toBe(false)
  expect(notReExported('packages/auth/domain/index.ts', '')).toBe(false)
})

test("every module outside the baseline is re-exported from its layer's barrel", () => {
  const modules = trackedFiles('packages/*/*/**/*.ts').filter((path) => !path.endsWith('.test.ts'))
  const offenders = modules.filter((path) => !baseline.includes(path) && notReExported(path, barrelOf(path)))
  expect(offenders, message).toEqual([])
})

test('every module of its baseline is still not re-exported', () => {
  expect(baseline.filter((path) => !notReExported(path, barrelOf(path)))).toEqual([])
})
