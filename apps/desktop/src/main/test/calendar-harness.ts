import { setTimeout as sleep } from 'node:timers/promises'
import { registerCalendarIpc } from '../calendar-ipc'
import { type CalendarServices, composeServices, restoreServices } from '../composition'
import type { CalendarEncryption, CalendarIpcRegistrar, CalendarPlatform } from '../platform'

type Handler = (event: unknown, ...args: unknown[]) => unknown

/** The app as its window sees it, over IPC, with no Electron process. */
export interface CalendarHarness {
  services: CalendarServices
  /** Rejects for a channel nothing handles, as `ipcRenderer.invoke` does. */
  invoke(channel: string, ...args: unknown[]): Promise<unknown>
  /** Every payload sent on the channel so far, oldest first. */
  broadcasts(channel: string): unknown[]
  /** Waits out the reads a change started, so none writes into a directory being removed. */
  settle(): Promise<void>
}

const SETTLE_POLL_MS = 20
/** Longer than any of the fake Anytype's latencies: past it, a read is stuck. */
const SETTLE_TIMEOUT_MS = 5_000
/** Lets a save a settled read started reach the disk. */
const SETTLE_GRACE_MS = 50

/** Seals by prefixing, so a sealed value is never the plain one, and opens only what it sealed. */
const fakeEncryption: CalendarEncryption = {
  isAvailable: () => true,
  selectedBackend: () => 'gnome_libsecret',
  encrypt: (plain) => Buffer.from(`sealed:${plain}`),
  decrypt: (sealed) => {
    const text = sealed.toString()
    if (!text.startsWith('sealed:')) throw new Error('not sealed by the fake encryption')
    return text.slice('sealed:'.length)
  },
}

/**
 * Composes the app over `userDataPath` and runs the restore a launch does. Launching again
 * over the same directory is a restart. The fake Anytype is chosen by
 * `ANYTYPE_CALENDAR_FAKE_AUTH=1`, which the caller sets.
 */
export async function launchCalendar(userDataPath: string): Promise<CalendarHarness> {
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
    services,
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
