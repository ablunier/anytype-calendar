import type { SchemaSelection } from '@anytype-calendar/schema/domain'
import { IpcChannel } from '@shared/ipc'
import { type CalendarHarness, FAKE_ANYTYPE_CODE } from './calendar-harness'

export async function signInWithFakeCode(calendar: CalendarHarness): Promise<void> {
  await calendar.invoke(IpcChannel.authStart)
  await calendar.invoke(IpcChannel.authSubmitCode, FAKE_ANYTYPE_CODE)
  await calendar.settle()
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
