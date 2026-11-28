import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apiAccessFor, apiKeyFor, authViewFor } from '@renderer/lib/session'
import { IpcChannel, type SessionSnapshot } from '@shared/ipc'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { type CalendarHarness, launchCalendar } from '../test/calendar-harness'

let userData: string
const launched: CalendarHarness[] = []

async function launch(): Promise<CalendarHarness> {
  const calendar = await launchCalendar(userData)
  launched.push(calendar)
  return calendar
}

const sessionReply = async (calendar: CalendarHarness) =>
  (await calendar.invoke(IpcChannel.sessionGet)) as SessionSnapshot

const sessionBroadcasts = (calendar: CalendarHarness) =>
  calendar.broadcasts(IpcChannel.sessionChanged) as SessionSnapshot[]

beforeEach(async () => {
  vi.stubEnv('ANYTYPE_CALENDAR_FAKE_AUTH', '1')
  userData = await mkdtemp(join(tmpdir(), 'anytype-calendar-'))
})

afterEach(async () => {
  await Promise.all(launched.splice(0).map((calendar) => calendar.settle()))
  await rm(userData, { recursive: true, force: true })
  vi.unstubAllEnvs()
})

describe('signing in by code', () => {
  test('starting the connection broadcasts the code prompt', async () => {
    const calendar = await launch()

    await calendar.invoke(IpcChannel.authStart)

    expect(sessionBroadcasts(calendar).map(authViewFor).at(-1)).toEqual({
      stage: 'code',
      challengeId: expect.stringMatching(/^ch_/),
      expiresAt: expect.any(Number),
    })
  })

  test('the code from Anytype connects, and the session broadcast carries the key hint', async () => {
    const calendar = await launch()
    await calendar.invoke(IpcChannel.authStart)

    await calendar.invoke(IpcChannel.authSubmitCode, '2749')

    const views = sessionBroadcasts(calendar).map(authViewFor)
    expect(views.slice(-2)).toEqual([{ stage: 'verifying', code: '2749' }, null])
    expect(apiKeyFor(await sessionReply(calendar))).toEqual({
      hint: expect.stringMatching(/^\w+$/),
      issuedAt: expect.any(Number),
    })
  })
})

async function signIn(calendar: CalendarHarness): Promise<void> {
  await calendar.invoke(IpcChannel.authStart)
  await calendar.invoke(IpcChannel.authSubmitCode, '2749')
}

describe('signing out', () => {
  test('broadcasts the start of sign-in, and leaves no key', async () => {
    const calendar = await launch()
    await signIn(calendar)

    await calendar.invoke(IpcChannel.authSignOut)

    expect(sessionBroadcasts(calendar).map(authViewFor).at(-1)).toEqual({ stage: 'start' })
    expect(apiKeyFor(await sessionReply(calendar))).toBeNull()
  })

  test('is remembered across a restart', async () => {
    const first = await launch()
    await signIn(first)
    await first.invoke(IpcChannel.authSignOut)
    await first.settle()

    const second = await launch()

    expect(authViewFor(await sessionReply(second))).toEqual({ stage: 'start' })
  })
})

describe('restarting over the same userData', () => {
  test('restores the session signed in before, with its key and access', async () => {
    const first = await launch()
    await signIn(first)
    const signedIn = apiKeyFor(await sessionReply(first))
    await first.settle()

    const second = await launch()

    const restored = await sessionReply(second)
    expect(authViewFor(restored)).toBeNull()
    expect(apiKeyFor(restored)).toEqual(signedIn)
    await second.settle()
    expect(apiAccessFor(await sessionReply(second))).toEqual({ spaceCount: null, canEdit: true })
  })
})
