import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as sleep } from 'node:timers/promises'
import { IN_MEMORY_AUTH_ACCEPTED_CODE } from '@anytype-calendar/auth/infrastructure'
import { afterEach, beforeEach, vi } from 'vitest'
import { registerCalendarIpc } from '../calendar-ipc'
import { type CalendarServices, composeServices, restoreServices } from '../composition'
import type { CalendarEncryption, CalendarIpcRegistrar, CalendarPlatform } from '../platform'

export const FAKE_ANYTYPE_CODE = IN_MEMORY_AUTH_ACCEPTED_CODE

type Handler = Parameters<CalendarIpcRegistrar['handle']>[1]

export interface CalendarHarness {
  /** Rejects for a channel nothing handles, as `ipcRenderer.invoke` does. */
  invoke(channel: string, ...args: unknown[]): Promise<unknown>
  /** Oldest first. */
  broadcasts(channel: string): unknown[]
  /** As the OS does when the user comes back to the app. */
  focusWindow(): void
  /** Waits out the reads a change started, so none writes into a directory being removed. */
  settle(): Promise<void>
}

export interface CalendarLauncher {
  /** A second launch in the same test reuses its `userData`, as a restart does. */
  launch(): Promise<CalendarHarness>
}

/** Longer than any of the fake Anytype's latencies: past it, a read is stuck. */
const SETTLE_TIMEOUT_MS = 5_000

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
export function setUpCalendarHarness(): CalendarLauncher {
  let userData: string | null = null
  const launched: CalendarHarness[] = []

  beforeEach(async () => {
    vi.stubEnv('ANYTYPE_CALENDAR_FAKE_AUTH', '1')
    userData = await mkdtemp(join(tmpdir(), 'anytype-calendar-'))
  })

  afterEach(async () => {
    try {
      await Promise.all(launched.splice(0).map((calendar) => calendar.settle()))
    } finally {
      if (userData) await rm(userData, { recursive: true, force: true })
      userData = null
      vi.unstubAllEnvs()
    }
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
  const broadcastsSent: { channel: string; payload: unknown }[] = []
  const focusListeners: (() => void)[] = []
  // Electron sends replies and broadcasts by structured clone, so a value it cannot clone
  // fails here too, and a payload mutated after it was sent keeps the shape it was sent with.
  const ipc: CalendarIpcRegistrar = {
    handle: (channel, handler) => {
      if (handlers.has(channel)) throw new Error(`a second handler for ${channel}`)
      handlers.set(channel, handler)
    },
    broadcast: (channel, payload) => broadcastsSent.push({ channel, payload: structuredClone(payload) }),
    onWindowFocus: (listener) => focusListeners.push(listener),
  }

  const services = composeServices(platform)
  const backgroundRuns = trackBackgroundRuns(services)
  registerCalendarIpc(ipc, services, {
    writeClipboard: () => {},
    openExternal: async () => {},
  })
  await restoreServices(services)

  return {
    invoke: async (channel, ...args) => {
      const handler = handlers.get(channel)
      if (!handler) throw new Error(`no handler for ${channel}`)
      return structuredClone(await handler({}, ...args))
    },
    broadcasts: (channel) =>
      broadcastsSent.filter((message) => message.channel === channel).map(({ payload }) => payload),
    focusWindow: () => {
      for (const listener of focusListeners) listener()
    },
    settle: () => backgroundRuns.settle(),
  }
}

interface Run {
  execute(...args: never[]): Promise<unknown>
}

/**
 * The runs `linkContexts` and the focus listeners start without awaiting, wrapped in place so every caller, the links
 * included, goes through the wrapper. Settling awaits each one still running, and those they
 * start in turn, rather than reading each context's phases.
 */
function trackBackgroundRuns({ auth, schema, events, feeds }: CalendarServices): { settle(): Promise<void> } {
  const running = new Set<Promise<unknown>>()
  const runs: Run[] = [
    auth.checkAuthAccess,
    auth.signOutOfAuth,
    schema.schemaSync,
    schema.rekeySchemaSelection,
    events.loadEventsSpan,
    feeds.refreshFeeds,
  ]
  for (const run of runs) {
    const execute = run.execute.bind(run)
    run.execute = (...args) => {
      const result = execute(...args)
      running.add(result)
      const forget = () => running.delete(result)
      result.then(forget, forget)
      return result
    }
  }

  return {
    settle: async () => {
      // Not `Date.now()`: a test may fake Date, and a frozen clock never reaches the deadline.
      const deadline = performance.now() + SETTLE_TIMEOUT_MS
      while (running.size > 0) {
        const left = deadline - performance.now()
        if (left <= 0) throw new Error('the calendar did not settle')
        await Promise.race([Promise.allSettled([...running]), sleep(left)])
      }
    },
  }
}
