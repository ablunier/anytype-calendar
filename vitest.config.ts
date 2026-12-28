import { resolve } from 'node:path'
import { configDefaults, defineConfig } from 'vitest/config'

// Matches the alias in apps/desktop/electron.vite.config.ts: tests run against package
// sources, so no build step is needed before `npm test`.
const workspaceAlias = {
  find: /^@anytype-calendar\/([^/]+)\/(domain|application|infrastructure)$/,
  replacement: resolve(__dirname, 'packages/$1/$2/index.ts'),
}

// One project per layer kind across all contexts, so `--project domain` runs every
// context's domain tests at once.
const layerProject = (layer: 'domain' | 'application' | 'infrastructure') => ({
  resolve: { alias: [workspaceAlias] },
  test: {
    name: layer,
    root: __dirname,
    // Only the components project has a DOM, so the packages cannot accidentally acquire one.
    environment: 'node' as const,
    include: [`packages/*/${layer}/**/*.test.ts`],
  },
})

// Mirrors the aliases in apps/desktop/electron.vite.config.ts's `renderer` block, so these
// tests resolve the same modules the app does.
const rendererAlias = [
  { find: '@renderer', replacement: resolve(__dirname, 'apps/desktop/src/renderer/src') },
  { find: '@shared', replacement: resolve(__dirname, 'apps/desktop/src/shared') },
  workspaceAlias,
]

// Hooks render, so their tests need the DOM of the components project, though they hold no JSX.
// A hook test is told apart by its name, use[A-Z]*.test.ts, wherever it sits.
const hookTests = 'apps/desktop/src/renderer/src/**/use[A-Z]*.test.ts'

// The modules under test are pure functions with no DOM dependency, so `node` is enough.
const rendererProject = {
  resolve: { alias: rendererAlias },
  test: {
    name: 'renderer',
    root: __dirname,
    environment: 'node' as const,
    include: ['apps/desktop/src/renderer/src/**/*.test.ts'],
    // A hook test not named use[A-Z]*.test.ts lands here and fails for want of a DOM, not with a clear error.
    exclude: [...configDefaults.exclude, hookTests],
  },
}

// React components, driven by role and by real key and pointer sequences under jsdom, and hooks.
const componentsProject = {
  resolve: { alias: rendererAlias },
  test: {
    name: 'components',
    root: __dirname,
    environment: 'jsdom' as const,
    include: ['apps/desktop/src/renderer/src/**/*.test.tsx', hookTests],
    setupFiles: ['apps/desktop/src/renderer/src/test/setup.ts'],
  },
}

const integrationTests = 'apps/desktop/src/main/**/*.integration.test.ts'

// The main process's pure glue — the modules under test import neither Electron nor Node
// core — with the aliases of electron.vite.config.ts's `main` block.
const mainProject = {
  resolve: {
    alias: [{ find: '@shared', replacement: resolve(__dirname, 'apps/desktop/src/shared') }, workspaceAlias],
  },
  test: {
    name: 'main',
    root: __dirname,
    environment: 'node' as const,
    include: ['apps/desktop/src/main/**/*.test.ts'],
    exclude: [...configDefaults.exclude, integrationTests],
  },
}

// The real composition and IPC handlers, over temporary userData directories and the fake
// Anytype, with every reply read through the renderer's own mappers: hence its aliases too.
const integrationProject = {
  resolve: { alias: rendererAlias },
  test: {
    name: 'integration',
    root: __dirname,
    environment: 'node' as const,
    include: [integrationTests],
    // The fake Anytype's latencies are real time: a restart test runs close to Vitest's 5 s
    // default. Well above the harness's own settle timeout, so a stuck settle names itself.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
}

// The agent skills' pure helpers, e.g. run-desktop's input events. Plain .mjs, no aliases.
const skillsProject = {
  test: {
    name: 'skills',
    root: __dirname,
    environment: 'node' as const,
    include: ['.agents/skills/**/*.test.mjs'],
  },
}

// The repository's own lint and layout rules: each proven to fail on a violation and to pass on
// code that follows its convention, under the real configuration.
const rulesProject = {
  test: {
    name: 'rules',
    root: __dirname,
    environment: 'node' as const,
    include: ['rules/**/*.test.ts'],
  },
}

export default defineConfig({
  test: {
    // Contexts are scaffolded before they have tests; an empty project is not a failure.
    passWithNoTests: true,
    projects: [
      layerProject('domain'),
      layerProject('application'),
      layerProject('infrastructure'),
      rendererProject,
      componentsProject,
      mainProject,
      integrationProject,
      skillsProject,
      rulesProject,
    ],
  },
})
