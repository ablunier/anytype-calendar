import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { parseJsonc, readRepoFile, repoRoot, ruleSandbox } from './repo'

interface BiomeOverride {
  includes?: string[]
  plugins?: string[]
  linter?: { rules?: Record<string, Record<string, unknown>> }
}

interface BiomeConfig {
  overrides?: BiomeOverride[]
}

interface BiomeDiagnostic {
  message: string
  category?: string
  location?: { path?: string }
}

export interface PluginFindings {
  // Paths of the fixtures the plugin reported, one entry per diagnostic.
  reported: string[]
}

const pluginPath = (plugin: string) => `./rules/biome/${plugin}.grit`

// A plugin's diagnostics carry the category `plugin` alone, so each message ends by naming its
// file, and that is how a finding is told apart from every other rule's.
export const pluginTag = (plugin: string) => `(rules/biome/${plugin}.grit)`

function realConfig(): BiomeConfig {
  return parseJsonc(readRepoFile('biome.json')) as BiomeConfig
}

function overrideOf(config: BiomeConfig, plugin: string): BiomeOverride {
  const override = config.overrides?.find((candidate) => candidate.plugins?.includes(pluginPath(plugin)))
  if (!override) throw new Error(`biome.json has no override that loads ${pluginPath(plugin)}`)
  return override
}

// A baseline entry is a negated exact path; a negated glob narrows the scope instead.
const isBaselineEntry = (include: string) => include.startsWith('!') && !/[*?[{]/.test(include)

export function baselineOf(plugin: string): string[] {
  return (overrideOf(realConfig(), plugin).includes ?? []).filter(isBaselineEntry).map((entry) => entry.slice(1))
}

function lint(config: BiomeConfig, files: Record<string, string>, fromRepo: string[], plugin: string): PluginFindings {
  const diagnostics = lintDiagnostics(config, files, fromRepo, plugin)
  return {
    reported: diagnostics.filter((d) => d.message.includes(pluginTag(plugin))).map((d) => d.location?.path ?? ''),
  }
}

function lintDiagnostics(
  config: BiomeConfig,
  files: Record<string, string>,
  fromRepo: string[],
  plugin?: string,
): BiomeDiagnostic[] {
  const sandbox = ruleSandbox()
  try {
    sandbox.write('biome.json', JSON.stringify(config))
    sandbox.copyFromRepo('rules/biome')
    for (const [path, content] of Object.entries(files)) sandbox.write(path, content)
    for (const path of fromRepo) sandbox.copyFromRepo(path)
    const paths = [...Object.keys(files), ...fromRepo]
    const result = spawnSync(
      join(repoRoot, 'node_modules/.bin/biome'),
      ['lint', '--reporter=json', '--vcs-enabled=false', '--max-diagnostics=none', ...paths],
      { cwd: sandbox.root, encoding: 'utf8' },
    )
    const report = JSON.parse(result.stdout) as { diagnostics: BiomeDiagnostic[] }
    const loadFailure = report.diagnostics.find((d) => d.category === 'plugin' && /loading of plugins/.test(d.message))
    if (loadFailure) throw new Error(`Biome could not load the plugins: ${loadFailure.message}`)
    // A plugin that fails at run time reports that alone, which a green case would read as a pass.
    const runFailure = report.diagnostics.find((d) => plugin && d.message.startsWith(`${plugin} errored`))
    if (runFailure) throw new Error(runFailure.message)
    return report.diagnostics
  } finally {
    sandbox.remove()
  }
}

// Lints fixtures under the repository's real biome.json, at the paths given.
export function lintWithPlugin(plugin: string, files: Record<string, string>): PluginFindings {
  const config = realConfig()
  overrideOf(config, plugin)
  return lint(config, files, [], plugin)
}

// Lints fixtures under the repository's real biome.json and returns the paths that one of Biome's
// own rules reported, named by its category (lint/style/noRestrictedImports).
export function lintWithRule(category: string, files: Record<string, string>): PluginFindings {
  return {
    reported: lintDiagnostics(realConfig(), files, [])
      .filter((d) => d.category === category)
      .map((d) => d.location?.path ?? ''),
  }
}

// Lints the plugin's baseline files as they are in the repository, with their exemption lifted:
// every one must still break the rule, or it leaves the baseline.
export function lintBaseline(plugin: string): PluginFindings & { baseline: string[] } {
  const config = realConfig()
  const override = overrideOf(config, plugin)
  const baseline = baselineOf(plugin)
  override.includes = (override.includes ?? []).filter((include) => !isBaselineEntry(include))
  return { ...lint(config, {}, baseline, plugin), baseline }
}

// The override that turns on one of Biome's own rules for a scope, named by its category.
function overrideOfRule(config: BiomeConfig, category: string): BiomeOverride {
  const [, group = '', rule = ''] = category.split('/')
  const override = config.overrides?.find((candidate) => candidate.linter?.rules?.[group]?.[rule] !== undefined)
  if (!override) throw new Error(`biome.json has no override that sets ${category}`)
  return override
}

// As lintBaseline, for one of Biome's own rules set in an override.
export function lintRuleBaseline(category: string): PluginFindings & { baseline: string[] } {
  const config = realConfig()
  const override = overrideOfRule(config, category)
  const baseline = (override.includes ?? []).filter(isBaselineEntry).map((entry) => entry.slice(1))
  override.includes = (override.includes ?? []).filter((include) => !isBaselineEntry(include))
  return {
    reported: lintDiagnostics(config, {}, baseline)
      .filter((d) => d.category === category)
      .map((d) => d.location?.path ?? ''),
    baseline,
  }
}
