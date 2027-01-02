import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { IN_MEMORY_AUTH_ACCEPTED_API_KEY } from '@anytype-calendar/auth/infrastructure'
import { _electron, test as base, type ElectronApplication, expect, type Page } from '@playwright/test'
import en from '../src/renderer/src/i18n/locales/en.json'

/** The copy the tests find elements by, so a reworded label never needs editing here too. */
export const copy = en

const BUILT_MAIN = join(__dirname, '../out/main/index.js')

export interface CalendarApp {
  window: Page
  /** Keeps the profile for the next launch. */
  quit(): Promise<void>
}

interface Fixtures {
  /** Every launch in one test shares its profile, so a second launch is a relaunch. */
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
      try {
        if (trace) await app.context().tracing.stop({ path: trace })
      } finally {
        await app.close()
      }
    }

    await use(async () => {
      const env = { ...process.env }
      // Electron set to plain Node mode would never open a window, and a dev server's URL
      // would load in place of the build.
      delete env.ELECTRON_RUN_AS_NODE
      delete env.ELECTRON_RENDERER_URL
      const app = await _electron.launch({
        // On Wayland, Electron finds the session's default socket even with WAYLAND_DISPLAY
        // unset, so only X11 keeps a run under `xvfb-run` off the real screen.
        args: [BUILT_MAIN, '--lang=en-US', ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : [])],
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
        .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => w.isVisible())), {
          // Main restores the session and loads preferences first; a cold CI runner is slow.
          timeout: 30_000,
        })
        .toBe(true)
      await app.context().tracing.start({ screenshots: true, snapshots: true })
      running.set(app, testInfo.outputPath(`trace-launch-${++launches}.zip`))
      return {
        window,
        quit: () => quit(app),
      }
    })

    // A crashed app must not keep the profile, which holds the fake key, on disk.
    for (const app of running.keys()) await quit(app).catch(() => {})
    await rm(profile, { recursive: true, force: true })
  },
})

async function connectWithApiKey(window: Page): Promise<void> {
  await window.getByRole('button', { name: copy.auth.start.pasteItInstead }).click()
  await window.getByRole('textbox', { name: copy.auth.apiKey.label }).fill(IN_MEMORY_AUTH_ACCEPTED_API_KEY)
  await window.getByRole('button', { name: copy.auth.apiKey.connect }).click()
  await window.getByRole('button', { name: copy.auth.success.continue }).click()
}

/** Ends with the calendar on screen: onboarding is skipped. */
export async function signInWithApiKey(window: Page): Promise<void> {
  await connectWithApiKey(window)
  await window.getByRole('button', { name: copy.onboarding.skip, exact: true }).click()
}

const PICKED_SPACE = 'Personal'

/** A type to pick, and the date property its card starts on. */
export interface PickedType {
  name: string
  fromDate: string
  /** A To date to pick, which the card starts without. */
  toDate?: string
}

/** A Meeting's seeded days are 2 to 23 of the month the app starts in. */
export const MEETING: PickedType = { name: 'Meeting', fromDate: 'start_date' }
/** A Task, unlike a Meeting, can be marked done. */
export const TASK: PickedType = { name: 'Task', fromDate: 'due_date' }

/** Ends with the calendar on screen, showing the picked type's sample events. */
export async function signInWithSchemaPicked(window: Page, picked: PickedType = MEETING): Promise<void> {
  await connectWithApiKey(window)
  const space = window.getByRole('checkbox', { name: PICKED_SPACE, exact: true })
  const type = window.getByRole('checkbox', {
    name: copy.common.showTypeObjects.replace('{{label}}', picked.name),
    exact: true,
  })
  // The native box is visually hidden under its label, so Space toggles it.
  for (const box of [space, type]) {
    await box.focus()
    await box.press('Space')
    await expect(box).toBeChecked()
  }
  // The date property is the type's default; a change to it should fail here, not in a later journey.
  await expect(window.getByLabel(copy.common.fromDate)).toHaveValue(picked.fromDate)
  if (picked.toDate) await window.getByLabel(copy.common.toDateOptional).selectOption(picked.toDate)
  await window.getByRole('button', { name: copy.onboarding.continue, exact: true }).click()
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeVisible()
}

/** Creates a Task on a day of the month grid on screen. */
export async function createTask(window: Page, day: number, title: string): Promise<void> {
  // The day number is clear of any object drawn in the cell.
  await window.locator(`td[data-day="${day}"] time`).dblclick()
  await window.getByRole('textbox', { name: copy.calendar.create.name }).fill(title)
  await window.getByRole('combobox', { name: copy.calendar.create.type }).selectOption({ label: TASK.name })
  await window.getByRole('button', { name: copy.calendar.create.submit, exact: true }).click()
  await expect(window.getByRole('dialog')).toBeHidden()
}

export async function openSettings(window: Page): Promise<void> {
  await window.getByRole('button', { name: copy.calendar.topbar.settings, exact: true }).click()
}

export { expect }
