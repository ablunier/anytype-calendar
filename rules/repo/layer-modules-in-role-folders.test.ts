// Convention: AGENTS.md, "Add modules under their role or technology folder", with the folders of
// docs/architecture.md: domain by role (model/, gateways/, repositories/, services/), application flat,
// infrastructure by technology.
import { expect, test } from 'vitest'
import { trackedFiles } from '../support/repo'

const message =
  "Put the module under its layer's role or technology folder: domain/{model,gateways,repositories,services}/, application/ flat, infrastructure/<technology>/. Convention: AGENTS.md"

const domainRoles = new Set(['model', 'gateways', 'repositories', 'services'])

export function misplaced(path: string): boolean {
  const match = /^packages\/[^/]+\/(domain|application|infrastructure)\/(.+)$/.exec(path)
  if (!match) return false
  const [, layer, rest = ''] = match
  const folders = rest.split('/').slice(0, -1)
  if (layer === 'application') return folders.length > 0
  if (folders.length === 0) return rest !== 'index.ts'
  return layer === 'domain' && !domainRoles.has(folders[0] ?? '')
}

test('reports a module at the root of domain or infrastructure, an unknown role, and a folder in application', () => {
  expect(misplaced('packages/auth/domain/session.ts')).toBe(true)
  expect(misplaced('packages/auth/infrastructure/anytype-auth-gateway.ts')).toBe(true)
  expect(misplaced('packages/auth/domain/helpers/x.ts')).toBe(true)
  expect(misplaced('packages/auth/application/sessions/submit.ts')).toBe(true)
})

test('passes the barrels, the role and technology folders, and a flat application', () => {
  expect(misplaced('packages/auth/domain/index.ts')).toBe(false)
  expect(misplaced('packages/auth/domain/model/session.ts')).toBe(false)
  expect(misplaced('packages/schema/infrastructure/json-file/x.ts')).toBe(false)
  expect(misplaced('packages/auth/application/submit-auth-code.ts')).toBe(false)
  expect(misplaced('packages/kernel/application/dispatch-guard.ts')).toBe(false)
})

test('every module of the repository sits in its folder', () => {
  const offenders = trackedFiles('packages/*/*/**/*.ts').filter(misplaced)
  expect(offenders, message).toEqual([])
})
