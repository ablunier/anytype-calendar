import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, test as base, type ElectronApplication, expect, type Page } from '@playwright/test'
import en from '../src/renderer/src/i18n/locales/en.json'

/** The copy the tests find elements by, so a reworded label never needs editing here too. */
export const copy = en

/** What the fake Anytype accepts; see `anytype/compose-anytype.ts`. */
export const FAKE_CODE = '2749'
const FAKE_API_KEY = 'ak_fake_2749'

const BUILT_MAIN = join(__dirname, '../out/main/index.js')

export interface CalendarApp {
  window: Page
  /** Quits the app, keeping the profile for the next launch. */
  quit(): Promise<void>
}

interface Fixtures {
  /** Starts the built app on this test's profile, as often as the test needs. */
  launch(): Promise<CalendarApp>
}

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads a fixture's dependencies from this pattern, and it needs none.
  launch: async ({}, use, testInfo) => {
    const profile = await mkdtemp(join(tmpdir(), 'anytype-calendar-e2e-'))
    const running = new Map<ElectronApplication, string | undefined>()
    let launches = 0

    // Electron's context is not one Playwright's `trace` option reaches, so each launch
    // records its own; `preserveOutput` drops them when the test passes.
    const quit = async (app: ElectronApplication): Promise<void> => {
      const trace = running.get(app)
      running.delete(app)
      if (trace) await app.context().tracing.stop({ path: trace })
      await app.close()
    }

    await use(async () => {
      const env = { ...process.env }
      // Electron set to plain Node mode would never open a window.
      delete env.ELECTRON_RUN_AS_NODE
      const app = await _electron.launch({
        args: [BUILT_MAIN, '--lang=en-US'],
        env: {
          ...env,
          ANYTYPE_CALENDAR_FAKE_AUTH: '1',
          ANYTYPE_CALENDAR_USER_DATA: profile,
          LANG: 'en_US.UTF-8',
        },
      })
      running.set(app, undefined)
      const window = await app.firstWindow()
      // The window is created hidden and shown on `ready-to-show`. A trace's screencast on a
      // window not yet shown can keep that event from ever firing, so recording waits for it.
      await expect
        .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => w.isVisible())))
        .toBe(true)
      await app.context().tracing.start({ screenshots: true, snapshots: true })
      running.set(app, testInfo.outputPath(`trace-launch-${++launches}.zip`))
      return {
        window,
        quit: () => quit(app),
      }
    })

    for (const app of running.keys()) await quit(app)
    await rm(profile, { recursive: true, force: true })
  },
})

/** Signs in with the fake key and skips onboarding, so the calendar is on screen. */
export async function signInWithApiKey(window: Page): Promise<void> {
  await window.getByRole('button', { name: copy.auth.start.pasteItInstead }).click()
  await window.getByRole('textbox', { name: copy.auth.apiKey.label }).fill(FAKE_API_KEY)
  await window.getByRole('button', { name: copy.auth.apiKey.connect }).click()
  await window.getByRole('button', { name: copy.auth.success.continue }).click()
  await window.getByRole('button', { name: copy.onboarding.skip, exact: true }).click()
}

export async function openSettings(window: Page): Promise<void> {
  await window.getByRole('button', { name: copy.calendar.topbar.settings, exact: true }).click()
}

export { expect }
