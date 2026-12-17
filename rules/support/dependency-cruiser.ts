import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { repoRoot, ruleSandbox } from './repo'

export interface CruiseViolation {
  from: string
  to: string
  rule: string
}

// Enough of an npm package for dependency-cruiser to resolve it into node_modules.
function fakePackage(name: string): Record<string, string> {
  return {
    [`node_modules/${name}/package.json`]: JSON.stringify({ name, version: '0.0.0', main: 'index.js' }),
    [`node_modules/${name}/index.js`]: 'module.exports = {}\n',
  }
}

// Cruises fixtures under the repository's real .dependency-cruiser.cjs and tsconfig.paths.json,
// with fake copies of the npm packages they import.
export function cruise(files: Record<string, string>, npmPackages: string[] = []): CruiseViolation[] {
  const sandbox = ruleSandbox()
  try {
    for (const config of ['.dependency-cruiser.cjs', 'tsconfig.paths.json', 'tsconfig.base.json']) {
      sandbox.copyFromRepo(config)
    }
    for (const name of npmPackages) {
      for (const [path, content] of Object.entries(fakePackage(name))) sandbox.write(path, content)
    }
    for (const [path, content] of Object.entries(files)) sandbox.write(path, content)
    const roots = [...new Set(Object.keys(files).map((path) => path.split('/')[0] ?? ''))]
    const result = spawnSync(
      join(repoRoot, 'tools/arch-lint/node_modules/.bin/depcruise'),
      ['--config', '.dependency-cruiser.cjs', '--output-type', 'json', ...roots],
      { cwd: sandbox.root, encoding: 'utf8' },
    )
    if (result.stdout === '') throw new Error(`dependency-cruiser failed: ${result.stderr}`)
    const report = JSON.parse(result.stdout) as {
      summary: { violations: { from: string; to: string; rule: { name: string } }[] }
    }
    return report.summary.violations.map((v) => ({ from: v.from, to: v.to, rule: v.rule.name }))
  } finally {
    sandbox.remove()
  }
}

export const rulesBrokenBy = (violations: CruiseViolation[], from: string) =>
  violations.filter((v) => v.from === from).map((v) => v.rule)
