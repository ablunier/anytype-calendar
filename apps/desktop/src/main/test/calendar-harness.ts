import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterEach, beforeEach, vi } from 'vitest'
import { registerCalendarIpc } from '../calendar-ipc'
import { type CalendarServices, composeServices, restoreServices } from '../composition'
import type { CalendarEncryption, CalendarIpcRegistrar, CalendarPlatform } from '../platform'

/** The code the fake Anytype accepts. */
export const FAKE_ANYTYPE_CODE = '2749'

type Handler = (event: unknown, ...args: unknown[]) => unknown

export interface CalendarHarness {
  /** Rejects for a channel nothing handles, as `ipcRenderer.invoke` does. */
  invoke(channel: string, ...args: unknown[]): Promise<unknown>
  /** Oldest first. */
  broadcasts(channel: string): unknown[]
  /** Waits out the reads a change started, so none writes into a directory being removed. */
  settle(): Promise<void>
}

export interface CalendarHarnessRun {
  /** A second launch in the same test reuses its `userData`, as a restart does. */
  launch(): Promise<CalendarHarness>
}

const SETTLE_POLL_MS = 20
/** Longer than any of the fake Anytype's latencies: past it, a read is stuck. */
const SETTLE_TIMEOUT_MS = 5_000
/** Lets a save a settled read started reach the disk. */
const SETTLE_GRACE_MS = 50

const SEALED_PREFIX = 'sealed:'

// A sealed value never equals the plain one, and only what it sealed opens.
const fakeEncryption: CalendarEncryption = {
  isAvailable: () => true,
  selectedBackend: () => 'gnome_libsecret',
  encrypt: (plain) => Buffer.from(`${SEALED_PREFIX}${plain}`),
  decrypt: (sealed) => {
    const text = sealed.toString()
    if (!text.startsWith(SEALED_PREFIX)) throw new Error('not sealed by the fake encryption')
    return text.slice(SEALED_PREFIX.length)
  },
}

/**
 * Call at the top of a test file. Each test gets its own temporary `userData` and the fake
 * Anytype, and after it every app launched is settled and the directory removed.
 */
export function setUpCalendarHarness(): CalendarHarnessRun {
  let userData: string | null = null
  const launched: CalendarHarness[] = []

  beforeEach(async () => {
    vi.stubEnv('ANYTYPE_CALENDAR_FAKE_AUTH', '1')
    userData = await mkdtemp(join(tmpdir(), 'anytype-calendar-'))
  })

  afterEach(async () => {
    await Promise.all(launched.splice(0).map((calendar) => calendar.settle()))
    if (userData) await rm(userData, { recursive: true, force: true })
    userData = null
    vi.unstubAllEnvs()
  })

  return {
    launch: async () => {
      if (!userData) throw new Error('launch() runs inside a test')
      const calendar = await launchCalendar(userData)
      launched.push(calendar)
      return calendar
    },
  }
}

async function launchCalendar(userDataPath: string): Promise<CalendarHarness> {
  const platform: CalendarPlatform = {
    userDataPath,
    appVersion: '0.0.0-test',
    os: 'linux',
    encryption: fakeEncryption,
  }
  const handlers = new Map<string, Handler>()
  const sent: { channel: string; payload: unknown }[] = []
  const ipc: CalendarIpcRegistrar = {
    handle: (channel, handler) => {
      if (handlers.has(channel)) throw new Error(`a second handler for ${channel}`)
      handlers.set(channel, handler)
    },
    broadcast: (channel, payload) => sent.push({ channel, payload }),
    onWindowFocus: () => {},
  }

  const services = composeServices(platform)
  registerCalendarIpc(ipc, services, {
    writeClipboard: () => {},
    openExternal: async () => {},
  })
  await restoreServices(services)

  return {
    invoke: async (channel, ...args) => {
      const handler = handlers.get(channel)
      if (!handler) throw new Error(`no handler for ${channel}`)
      return handler({}, ...args)
    },
    broadcasts: (channel) => sent.filter((message) => message.channel === channel).map(({ payload }) => payload),
    settle: () => settle(services),
  }
}

async function settle({ auth, schema, events }: CalendarServices): Promise<void> {
  const busy = (): boolean => {
    const session = auth.authSession.get()
    return (
      session.phase === 'verifying' ||
      session.phase === 'verifying-key' ||
      // A restored key's access is checked in the background.
      (session.phase === 'connected' && session.access === null) ||
      schema.schemaState.get().phase === 'syncing' ||
      events.eventsState.get().phase === 'loading'
    )
  }
  const deadline = Date.now() + SETTLE_TIMEOUT_MS
  while (busy()) {
    if (Date.now() > deadline) throw new Error('the calendar did not settle')
    await sleep(SETTLE_POLL_MS)
  }
  await sleep(SETTLE_GRACE_MS)
}
