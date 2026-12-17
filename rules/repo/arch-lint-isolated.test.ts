// Convention: AGENTS.md, "Do not fold `tools/arch-lint` into the root `devDependencies`." Why:
// tools/arch-lint/README.md.
import { expect, test } from 'vitest'
import { readRepoFile } from '../support/repo'

const message =
  'Keep dependency-cruiser in tools/arch-lint, outside the workspace: it needs its own TypeScript. Convention: AGENTS.md, and tools/arch-lint/README.md'

interface PackageJson {
  workspaces?: string[]
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

function foldsArchLint(rootPackage: PackageJson): boolean {
  const dependencies = { ...rootPackage.dependencies, ...rootPackage.devDependencies }
  return 'dependency-cruiser' in dependencies || (rootPackage.workspaces ?? []).some((w) => w.startsWith('tools'))
}

test('reports dependency-cruiser in the root dependencies, or tools/ as a workspace', () => {
  expect(foldsArchLint({ devDependencies: { 'dependency-cruiser': '^18.9.0' } })).toBe(true)
  expect(foldsArchLint({ workspaces: ['apps/*', 'packages/*', 'tools/*'] })).toBe(true)
})

test('passes a root package without either', () => {
  expect(foldsArchLint({ workspaces: ['apps/*', 'packages/*'], devDependencies: { vitest: '^5.1.2' } })).toBe(false)
})

test('the root package.json keeps tools/arch-lint apart', () => {
  expect(foldsArchLint(JSON.parse(readRepoFile('package.json')) as PackageJson), message).toBe(false)
})
