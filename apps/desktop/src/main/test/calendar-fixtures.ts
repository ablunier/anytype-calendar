import type { SchemaSelection } from '@anytype-calendar/schema/domain'
import { type FeedsAddResult, IpcChannel } from '@shared/ipc'
import { type CalendarHarness, FAKE_ANYTYPE_CODE } from './calendar-harness'

/** `settle: false` returns at once, for a test that reads what the sign-in has not yet finished. */
export async function signInWithFakeCode(calendar: CalendarHarness, { settle = true } = {}): Promise<void> {
  await calendar.invoke(IpcChannel.authStart)
  await calendar.invoke(IpcChannel.authSubmitCode, FAKE_ANYTYPE_CODE)
  if (settle) await calendar.settle()
}

export function latestBroadcast<T>(calendar: CalendarHarness, channel: string): T {
  const broadcasts = calendar.broadcasts(channel)
  if (broadcasts.length === 0) throw new Error(`nothing was broadcast on ${channel}`)
  return broadcasts[broadcasts.length - 1] as T
}

export async function addFeed(calendar: CalendarHarness, url: string, name = '') {
  const outcome = (await calendar.invoke(IpcChannel.feedsAdd, { url, name })) as FeedsAddResult
  if (!outcome.ok) throw new Error(`the feed was refused: ${JSON.stringify(outcome)}`)
  return outcome.id
}

// Keyed to the fake Anytype's own spaces and types.
export const PERSONAL_MEETINGS_AND_TASKS: SchemaSelection = {
  spaceIds: ['sp_personal'],
  types: [
    {
      spaceId: 'sp_personal',
      typeKey: 'meeting',
      from: 'start_date',
      to: 'end_date',
      includesTime: true,
      colourBy: null,
      panel: [],
      done: null,
      location: 'location',
    },
    {
      spaceId: 'sp_personal',
      typeKey: 'task',
      from: 'due_date',
      to: null,
      includesTime: true,
      colourBy: 'priority',
      panel: ['priority'],
      done: 'done',
      location: null,
    },
  ],
  queries: [],
}
