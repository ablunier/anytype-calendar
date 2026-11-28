import { apiAccessFor, apiKeyFor, authViewFor } from '@renderer/lib/session'
import { IpcChannel, type SessionSnapshot } from '@shared/ipc'
import { describe, expect, test } from 'vitest'
import { type CalendarHarness, FAKE_ANYTYPE_CODE, setUpCalendarHarness } from '../test/calendar-harness'

const { launch } = setUpCalendarHarness()

const sessionReply = async (calendar: CalendarHarness) =>
  (await calendar.invoke(IpcChannel.sessionGet)) as SessionSnapshot

const sessionBroadcasts = (calendar: CalendarHarness) =>
  calendar.broadcasts(IpcChannel.sessionChanged) as SessionSnapshot[]

async function signIn(calendar: CalendarHarness): Promise<void> {
  await calendar.invoke(IpcChannel.authStart)
  await calendar.invoke(IpcChannel.authSubmitCode, FAKE_ANYTYPE_CODE)
}

describe('signing in by code', () => {
  test('starting the connection broadcasts the code prompt', async () => {
    const calendar = await launch()

    await calendar.invoke(IpcChannel.authStart)

    const prompt = sessionBroadcasts(calendar).map(authViewFor).at(-1)
    expect(prompt).toEqual({
      stage: 'code',
      challengeId: expect.stringMatching(/^ch_/),
      expiresAt: expect.any(Number),
    })
    expect(authViewFor(await sessionReply(calendar))).toEqual(prompt)
  })

  test('the code from Anytype connects, and the session broadcast carries the key hint', async () => {
    const calendar = await launch()
    await calendar.invoke(IpcChannel.authStart)

    await calendar.invoke(IpcChannel.authSubmitCode, FAKE_ANYTYPE_CODE)

    const broadcasts = sessionBroadcasts(calendar)
    expect(broadcasts.map(authViewFor).slice(-2)).toEqual([{ stage: 'verifying', code: FAKE_ANYTYPE_CODE }, null])
    const key = apiKeyFor(broadcasts[broadcasts.length - 1])
    expect(key).toEqual({ hint: expect.stringMatching(/^\w+$/), issuedAt: expect.any(Number) })
    expect(apiKeyFor(await sessionReply(calendar))).toEqual(key)
  })
})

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
