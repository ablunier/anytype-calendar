import { selectionFor, spacesFor, syncViewFor, tracksAnyType, typesFor } from '@renderer/lib/schema'
import { IpcChannel, type SchemaSelectionSnapshot, type SchemaSnapshot } from '@shared/ipc'
import { describe, expect, test } from 'vitest'
import { PERSONAL_MEETINGS_AND_TASKS, signInWithFakeCode } from '../test/calendar-fixtures'
import { type CalendarHarness, setUpCalendarHarness } from '../test/calendar-harness'

const { launch } = setUpCalendarHarness()

const schemaReply = async (calendar: CalendarHarness) => (await calendar.invoke(IpcChannel.schemaGet)) as SchemaSnapshot

const selectionReply = async (calendar: CalendarHarness) =>
  (await calendar.invoke(IpcChannel.schemaSelectionGet)) as SchemaSelectionSnapshot

const schemaBroadcasts = (calendar: CalendarHarness) =>
  calendar.broadcasts(IpcChannel.schemaChanged) as SchemaSnapshot[]

const selectionBroadcasts = (calendar: CalendarHarness) =>
  calendar.broadcasts(IpcChannel.schemaSelectionChanged) as SchemaSelectionSnapshot[]

describe('syncing the schema', () => {
  test('signing in syncs the account, in the reply and the broadcast', async () => {
    const calendar = await launch()

    await signInWithFakeCode(calendar)

    const reply = await schemaReply(calendar)
    expect(syncViewFor(reply, Date.now())).toMatchObject({ state: 'synced', hasResult: true })
    expect(spacesFor(reply).map(({ key }) => key)).toContain('sp_personal')
    expect(typesFor(reply).map(({ key }) => key)).toEqual(
      expect.arrayContaining(['sp_personal:meeting', 'sp_personal:task']),
    )
    const broadcasts = schemaBroadcasts(calendar)
    expect(broadcasts.map((state) => syncViewFor(state, Date.now()).state)).toEqual(['syncing', 'synced'])
    expect(typesFor(broadcasts.at(-1) as SchemaSnapshot)).toEqual(typesFor(reply))
  })

  test('asking for a sync again replies and broadcasts a fresh one', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    const before = schemaBroadcasts(calendar).length

    await calendar.invoke(IpcChannel.schemaSync)

    const broadcasts = schemaBroadcasts(calendar)
    expect(broadcasts.length).toBeGreaterThan(before)
    expect(syncViewFor(broadcasts.at(-1) as SchemaSnapshot, Date.now()).state).toBe('synced')
    expect(typesFor(await schemaReply(calendar))).toEqual(typesFor(broadcasts.at(-1) as SchemaSnapshot))
  })
})

describe('the schema selection', () => {
  test('is unset until saved', async () => {
    const calendar = await launch()

    expect(await selectionReply(calendar)).toEqual({ phase: 'unset' })
  })

  test('saving broadcasts it, and reads back as the one saved', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)

    await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)

    const saved = { phase: 'saved', selection: PERSONAL_MEETINGS_AND_TASKS }
    const types = typesFor(await schemaReply(calendar))
    const broadcast = selectionBroadcasts(calendar).at(-1) as SchemaSelectionSnapshot
    const reply = await selectionReply(calendar)
    for (const snapshot of [broadcast, reply]) {
      expect(snapshot).toEqual(saved)
      expect(tracksAnyType(snapshot)).toBe(true)
      expect(selectionFor(snapshot, types)).toMatchObject({
        spaceKeys: ['sp_personal'],
        typeKeys: ['sp_personal:meeting', 'sp_personal:task'],
      })
    }
  })

  test('is still saved after a restart over the same userData', async () => {
    const first = await launch()
    await signInWithFakeCode(first)
    await first.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)
    await first.settle()

    const second = await launch()
    await second.settle()

    const restored = await selectionReply(second)
    expect(restored).toEqual({ phase: 'saved', selection: PERSONAL_MEETINGS_AND_TASKS })
    expect(selectionFor(restored, typesFor(await schemaReply(second))).typeKeys).toEqual([
      'sp_personal:meeting',
      'sp_personal:task',
    ])
  })

  test('refuses a value that is not a selection, and keeps what was saved', async () => {
    const calendar = await launch()
    await signInWithFakeCode(calendar)
    await calendar.invoke(IpcChannel.schemaSelectionSave, PERSONAL_MEETINGS_AND_TASKS)

    await expect(calendar.invoke(IpcChannel.schemaSelectionSave, { spaceIds: 'sp_personal' })).rejects.toThrow(
      'not a schema selection',
    )

    expect(await selectionReply(calendar)).toEqual({ phase: 'saved', selection: PERSONAL_MEETINGS_AND_TASKS })
  })
})
