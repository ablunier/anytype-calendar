import { beforeAll, expect, test } from 'vitest'
import { type CruiseViolation, cruise, rulesBrokenBy } from '../support/dependency-cruiser'

const rule = 'main-electron-only-in-entry'
const main = 'apps/desktop/src/main'
let violations: CruiseViolation[]

beforeAll(() => {
  violations = cruise(
    {
      [`${main}/events/events-ipc.ts`]: "import { ipcMain } from 'electron'\nexport const a = ipcMain\n",
      [`${main}/index.ts`]: "import { app } from 'electron'\nexport const a = app\n",
      [`${main}/squirrel-startup.ts`]: "import { app } from 'electron'\nexport const a = app\n",
      [`${main}/updates/auto-update.ts`]: "import { autoUpdater } from 'electron'\nexport const a = autoUpdater\n",
    },
    ['electron'],
  )
})

test('reports a main module other than the entry points that imports Electron', () => {
  expect(rulesBrokenBy(violations, `${main}/events/events-ipc.ts`)).toContain(rule)
})

test('passes index.ts, squirrel-startup.ts and updates/auto-update.ts', () => {
  expect(violations.filter((v) => v.rule === rule && v.from !== `${main}/events/events-ipc.ts`)).toEqual([])
})
