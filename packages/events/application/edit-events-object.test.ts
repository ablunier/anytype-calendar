import { describe, expect, test, vi } from 'vitest'
import type {
  EventsGateway,
  EventsObjectRef,
  EventsSource,
  EventsSpanLoad,
  EventsTimeZone,
  EventsWriteResult,
  EventsWriter,
} from '../domain'
import { CreateEventsObject, RescheduleEventsObject, SetEventsObjectDone } from './edit-events-object'
import { EventsSpanStore } from './events-span-store'
import { LoadEventsSpan } from './load-events-span'

const API_KEY = 'ak_secret'
const NOW = Date.UTC(2026, 8, 14, 9, 30)

const UTC: EventsTimeZone = {
  startOfDay: ({ year, month, day }) => Date.UTC(year, month, day),
  at: ({ year, month, day }, minute) => Date.UTC(year, month, day, 0, minute),
  dayOf: (instant) => {
    const date = new Date(instant)
    return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() }
  },
}

const SEPTEMBER = { kind: 'month', year: 2026, month: 8 } as const

const MEETINGS: EventsSource = {
  kind: 'type',
  spaceId: 'sp_1',
  typeKey: 'meeting',
  from: 'start_date',
  to: 'end_date',
  includesTime: true,
}
const TASKS: EventsSource = {
  kind: 'type',
  spaceId: 'sp_1',
  typeKey: 'task',
  from: 'due_date',
  to: null,
  includesTime: false,
  done: 'done',
}
const OPEN_TASKS: EventsSource = { ...TASKS, kind: 'query', queryId: 'q_open', viewId: null }

const standup: EventsObjectRef = {
  id: 'obj_1',
  title: 'Standup',
  start: Date.UTC(2026, 8, 14, 9),
  end: Date.UTC(2026, 8, 14, 9, 30),
}
const invoice: EventsObjectRef = { id: 'obj_2', title: 'Invoice', start: Date.UTC(2026, 8, 20), end: null, done: false }

const OK: EventsWriteResult = { ok: true, value: null }
const MEETING_TYPE = { kind: 'type', typeKey: 'meeting' } as const
const TASK_TYPE_REF = { kind: 'type', typeKey: 'task' } as const
const INVALID = { ok: false, failure: 'invalid' }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

async function setup({
  sources = [MEETINGS, TASKS] as EventsSource[],
  write = async (): Promise<EventsWriteResult<never> | EventsWriteResult> => OK,
  initial = { meeting: [standup], task: [invoice], q_open: [invoice] } as Record<string, EventsObjectRef[]>,
} = {}) {
  let refs = initial
  const gateway = {
    listObjects: vi.fn<EventsGateway['listObjects']>(async (_key, source) => ({
      ok: true,
      value: refs[source.kind === 'type' ? source.typeKey : source.queryId] ?? [],
    })),
  }
  const writer = {
    reschedule: vi.fn<EventsWriter['reschedule']>(write),
    create: vi.fn<EventsWriter['create']>(async () => {
      const result = await write()
      return result.ok ? { ok: true, value: { id: 'obj_new' } } : result
    }),
    setDone: vi.fn<EventsWriter['setDone']>(write),
    addToCollection: vi.fn<EventsWriter['addToCollection']>(async () => OK),
  }
  const store = new EventsSpanStore()
  let apiKey: string | null = API_KEY
  const apiKeys = { current: async () => apiKey }
  const selection = { current: () => sources }
  const load = new LoadEventsSpan({ gateway, apiKeys, sources: selection, zone: UTC, store, now: () => NOW })
  await load.execute(SEPTEMBER)
  const deps = { writer, apiKeys, sources: selection, zone: UTC, store, load }
  return {
    gateway,
    writer,
    store,
    setRefs: (next: typeof refs) => {
      refs = next
    },
    forgetKey: () => {
      apiKey = null
    },
    reschedule: new RescheduleEventsObject(deps),
    create: new CreateEventsObject(deps),
    setDone: new SetEventsObjectDone(deps),
  }
}

const objectsIn = (state: EventsSpanLoad) =>
  state.phase === 'idle'
    ? []
    : (state.last?.objects ?? []).map(({ id, start, end, done }) => ({ id, start, end, done }))

describe('rescheduling', () => {
  test("writes the object's new dates to the source's properties, keeping how long it lasts, then reads the span again", async () => {
    const { reschedule, writer, gateway } = await setup()
    gateway.listObjects.mockClear()

    await expect(
      reschedule.execute({
        spaceId: 'sp_1',
        id: 'obj_1',
        source: MEETING_TYPE,
        change: { kind: 'move', start: { day: { year: 2026, month: 8, day: 16 }, minute: 14 * 60 } },
      }),
    ).resolves.toEqual({ ok: true })
    expect(writer.reschedule).toHaveBeenCalledWith(
      API_KEY,
      { spaceId: 'sp_1', id: 'obj_1' },
      { start_date: Date.UTC(2026, 8, 16, 14), end_date: Date.UTC(2026, 8, 16, 14, 30) },
    )
    expect(gateway.listObjects).toHaveBeenCalled()
  })

  test('draws the object where it was moved to while the write is in flight, until the span is read again', async () => {
    const pending = deferred<EventsWriteResult>()
    const { reschedule, store, setRefs } = await setup({ write: () => pending.promise })
    const moved = Date.UTC(2026, 8, 16, 14)

    const done = reschedule.execute({
      spaceId: 'sp_1',
      id: 'obj_1',
      source: MEETING_TYPE,
      change: { kind: 'move', start: { day: { year: 2026, month: 8, day: 16 }, minute: 14 * 60 } },
    })
    expect(objectsIn(store.shown())).toContainEqual(expect.objectContaining({ id: 'obj_1', start: moved }))
    // What the store was loaded with is left alone: the edit is only drawn over it.
    expect(objectsIn(store.get())).toContainEqual(expect.objectContaining({ id: 'obj_1', start: standup.start }))

    setRefs({ meeting: [{ ...standup, start: moved, end: moved + 30 * 60_000 }], task: [invoice] })
    pending.resolve(OK)
    await done
    expect(objectsIn(store.shown())).toContainEqual(expect.objectContaining({ id: 'obj_1', start: moved }))
    expect(store.shown()).toBe(store.get())
  })

  test('puts the object back, and says why, when Anytype refuses the write', async () => {
    const { reschedule, store, gateway } = await setup({
      write: async () => ({ ok: false, failure: 'rejected', message: 'not a date' }),
    })
    gateway.listObjects.mockClear()

    await expect(
      reschedule.execute({
        spaceId: 'sp_1',
        id: 'obj_1',
        source: MEETING_TYPE,
        change: { kind: 'move', start: { day: { year: 2026, month: 8, day: 16 }, minute: 600 } },
      }),
    ).resolves.toEqual({ ok: false, failure: 'rejected', message: 'not a date' })
    expect(objectsIn(store.shown())).toContainEqual(expect.objectContaining({ id: 'obj_1', start: standup.start }))
    expect(gateway.listObjects).not.toHaveBeenCalled()
  })

  test('reads a write that never answered as Anytype being unreachable', async () => {
    const { reschedule } = await setup({ write: async () => Promise.reject(new Error('ECONNREFUSED')) })
    await expect(
      reschedule.execute({
        spaceId: 'sp_1',
        id: 'obj_1',
        source: MEETING_TYPE,
        change: { kind: 'move', start: { day: { year: 2026, month: 8, day: 16 }, minute: 600 } },
      }),
    ).resolves.toEqual({ ok: false, failure: 'unreachable' })
  })

  test('writes the From alone when the start is pulled, and refuses a source with no To of its own', async () => {
    const { reschedule, writer } = await setup()
    const change = { kind: 'resize-start', start: { day: { year: 2026, month: 8, day: 12 }, minute: null } } as const

    await expect(reschedule.execute({ spaceId: 'sp_1', id: 'obj_1', source: MEETING_TYPE, change })).resolves.toEqual({
      ok: true,
    })
    expect(writer.reschedule).toHaveBeenCalledWith(
      API_KEY,
      { spaceId: 'sp_1', id: 'obj_1' },
      { start_date: Date.UTC(2026, 8, 12, 9) },
    )

    writer.reschedule.mockClear()
    await expect(reschedule.execute({ spaceId: 'sp_1', id: 'obj_2', source: TASK_TYPE_REF, change })).resolves.toEqual(
      INVALID,
    )
    expect(writer.reschedule).not.toHaveBeenCalled()
  })

  test('writes no To for an object that has none, and refuses to resize a source without one', async () => {
    const { reschedule, writer } = await setup()
    const day = { year: 2026, month: 8, day: 22 }

    await reschedule.execute({
      spaceId: 'sp_1',
      id: 'obj_2',
      source: TASK_TYPE_REF,
      change: { kind: 'move', start: { day, minute: null } },
    })
    expect(writer.reschedule).toHaveBeenCalledWith(
      API_KEY,
      { spaceId: 'sp_1', id: 'obj_2' },
      {
        due_date: Date.UTC(2026, 8, 22),
      },
    )

    await expect(
      reschedule.execute({
        spaceId: 'sp_1',
        id: 'obj_2',
        source: TASK_TYPE_REF,
        change: { kind: 'resize', end: { day, minute: null } },
      }),
    ).resolves.toEqual(INVALID)
    await expect(
      reschedule.execute({ spaceId: 'sp_1', id: 'obj_2', source: TASK_TYPE_REF, change: { kind: 'clear-end' } }),
    ).resolves.toEqual(INVALID)
  })

  test('writes only the To when it is set, and clears it alone, drawing the object so in between', async () => {
    const pending = deferred<EventsWriteResult>()
    const { reschedule, writer, store } = await setup()
    const target = { spaceId: 'sp_1', id: 'obj_1' }

    await reschedule.execute({
      ...target,
      source: MEETING_TYPE,
      change: { kind: 'resize', end: { day: { year: 2026, month: 8, day: 14 }, minute: 10 * 60 + 20 } },
    })
    expect(writer.reschedule).toHaveBeenLastCalledWith(API_KEY, target, { end_date: Date.UTC(2026, 8, 14, 10, 20) })

    writer.reschedule.mockImplementation(() => pending.promise)
    const clearing = reschedule.execute({ ...target, source: MEETING_TYPE, change: { kind: 'clear-end' } })
    expect(objectsIn(store.shown())).toContainEqual(
      expect.objectContaining({ id: 'obj_1', start: standup.start, end: null }),
    )
    pending.resolve(OK)
    await expect(clearing).resolves.toEqual({ ok: true })
    expect(writer.reschedule).toHaveBeenLastCalledWith(API_KEY, target, { end_date: null })
  })

  test('refuses to set or clear the To of a source whose To is its From', async () => {
    const { reschedule, writer } = await setup({ sources: [{ ...MEETINGS, to: 'start_date' }, TASKS] })
    const target = { spaceId: 'sp_1', id: 'obj_1' }
    await expect(
      reschedule.execute({ ...target, source: MEETING_TYPE, change: { kind: 'clear-end' } }),
    ).resolves.toEqual(INVALID)
    await expect(
      reschedule.execute({
        ...target,
        source: MEETING_TYPE,
        change: { kind: 'resize', end: { day: { year: 2026, month: 8, day: 15 }, minute: null } },
      }),
    ).resolves.toEqual(INVALID)
    expect(writer.reschedule).not.toHaveBeenCalled()
  })

  test('refuses an object that is not on the span, or whose pick is no longer chosen', async () => {
    const change = { kind: 'move', start: { day: { year: 2026, month: 8, day: 16 }, minute: 600 } } as const
    const { reschedule, writer } = await setup()
    await expect(reschedule.execute({ spaceId: 'sp_1', id: 'obj_9', source: TASK_TYPE_REF, change })).resolves.toEqual({
      ok: false,
      failure: 'gone',
    })

    const unchosen = await setup({ sources: [MEETINGS, TASKS] })
    const sources = [TASKS]
    const narrowed = new RescheduleEventsObject({
      writer: unchosen.writer,
      apiKeys: { current: async () => API_KEY },
      sources: { current: () => sources },
      zone: UTC,
      store: unchosen.store,
      load: new LoadEventsSpan({
        gateway: unchosen.gateway,
        apiKeys: { current: async () => API_KEY },
        sources: { current: () => sources },
        zone: UTC,
        store: unchosen.store,
      }),
    })
    await expect(narrowed.execute({ spaceId: 'sp_1', id: 'obj_1', source: MEETING_TYPE, change })).resolves.toEqual({
      ok: false,
      failure: 'gone',
    })
    expect(writer.reschedule).not.toHaveBeenCalled()
  })

  test('reads a missing key as unauthorized, without asking Anytype', async () => {
    const { reschedule, writer, forgetKey } = await setup()
    forgetKey()
    await expect(
      reschedule.execute({
        spaceId: 'sp_1',
        id: 'obj_1',
        source: MEETING_TYPE,
        change: { kind: 'move', start: { day: { year: 2026, month: 8, day: 16 }, minute: 600 } },
      }),
    ).resolves.toEqual({ ok: false, failure: 'unauthorized' })
    expect(writer.reschedule).not.toHaveBeenCalled()
  })
})

describe('creating', () => {
  test("creates an object of a chosen type at the slot, placed by the type's dates", async () => {
    const { create, writer } = await setup()

    await expect(
      create.execute({
        spaceId: 'sp_1',
        typeKey: 'meeting',
        name: 'Retro',
        at: { day: { year: 2026, month: 8, day: 18 }, minute: 16 * 60 },
      }),
    ).resolves.toEqual({ ok: true })
    expect(writer.create).toHaveBeenCalledWith(API_KEY, {
      spaceId: 'sp_1',
      typeKey: 'meeting',
      name: 'Retro',
      dates: { start_date: Date.UTC(2026, 8, 18, 16), end_date: Date.UTC(2026, 8, 18, 17) },
    })
  })

  test('refuses a type that is not chosen, or is chosen only through a query', async () => {
    const { create, writer } = await setup({ sources: [MEETINGS, OPEN_TASKS] })
    const at = { day: { year: 2026, month: 8, day: 18 }, minute: null }

    await expect(create.execute({ spaceId: 'sp_1', typeKey: 'task', name: 'x', at })).resolves.toEqual({
      ok: false,
      failure: 'gone',
    })
    await expect(create.execute({ spaceId: 'sp_2', typeKey: 'meeting', name: 'x', at })).resolves.toEqual({
      ok: false,
      failure: 'gone',
    })
    expect(writer.create).not.toHaveBeenCalled()
  })

  const retro = {
    spaceId: 'sp_1',
    typeKey: 'meeting',
    name: 'Retro',
    at: { day: { year: 2026, month: 8, day: 18 }, minute: 16 * 60 },
  }

  test('adds the new object to the collection picked, then reads the span again once', async () => {
    const { create, writer, gateway } = await setup()
    gateway.listObjects.mockClear()
    writer.addToCollection.mockImplementation(async () => {
      expect(gateway.listObjects).not.toHaveBeenCalled()
      return OK
    })

    await expect(create.execute({ ...retro, collectionId: 'col_q4' })).resolves.toEqual({ ok: true })

    expect(writer.addToCollection).toHaveBeenCalledWith(API_KEY, { spaceId: 'sp_1', collectionId: 'col_q4' }, 'obj_new')
    // Once per chosen source: one read of the span.
    expect(gateway.listObjects).toHaveBeenCalledTimes(2)
  })

  test('adds to no collection when none is picked', async () => {
    const { create, writer } = await setup()
    await create.execute(retro)
    expect(writer.addToCollection).not.toHaveBeenCalled()
  })

  test('keeps the object created, and says why, when adding it to the collection is refused', async () => {
    const { create, writer, store, setRefs } = await setup()
    writer.addToCollection.mockResolvedValue({ ok: false, failure: 'rejected', message: 'object not found' })
    const created: EventsObjectRef = { id: 'obj_new', title: 'Retro', start: Date.UTC(2026, 8, 18, 16), end: null }
    setRefs({ meeting: [standup, created], task: [invoice] })

    await expect(create.execute({ ...retro, collectionId: 'col_gone' })).resolves.toEqual({
      ok: true,
      collection: { failure: 'rejected', message: 'object not found' },
    })
    expect(objectsIn(store.get()).map(({ id }) => id)).toContain('obj_new')
  })

  test('reads an add that never answered as Anytype being unreachable', async () => {
    const { create, writer } = await setup()
    writer.addToCollection.mockRejectedValue(new TypeError('fetch failed'))
    await expect(create.execute({ ...retro, collectionId: 'col_q4' })).resolves.toEqual({
      ok: true,
      collection: { failure: 'unreachable' },
    })
  })

  test('touches no collection when the create is refused', async () => {
    const { create, writer } = await setup({
      write: async () => ({ ok: false, failure: 'not-granted' }),
    })
    await expect(create.execute({ ...retro, collectionId: 'col_q4' })).resolves.toEqual({
      ok: false,
      failure: 'not-granted',
    })
    expect(writer.addToCollection).not.toHaveBeenCalled()
  })
})

describe('completing', () => {
  test("ticks the source's Done checkbox, drawing the object done while Anytype is asked", async () => {
    const pending = deferred<EventsWriteResult>()
    const { setDone, writer, store } = await setup({ write: () => pending.promise })

    const result = setDone.execute({ spaceId: 'sp_1', id: 'obj_2', source: TASK_TYPE_REF, done: true })
    expect(objectsIn(store.shown())).toContainEqual(expect.objectContaining({ id: 'obj_2', done: true }))
    await vi.waitFor(() => expect(writer.setDone).toHaveBeenCalled())
    expect(writer.setDone).toHaveBeenCalledWith(API_KEY, { spaceId: 'sp_1', id: 'obj_2' }, 'done', true)

    pending.resolve({ ok: false, failure: 'not-granted' })
    await expect(result).resolves.toEqual({ ok: false, failure: 'not-granted' })
    expect(objectsIn(store.shown())).toContainEqual(expect.objectContaining({ id: 'obj_2', done: false }))
  })

  test('refuses an object whose source has no Done', async () => {
    const { setDone, writer } = await setup()
    await expect(setDone.execute({ spaceId: 'sp_1', id: 'obj_1', source: MEETING_TYPE, done: true })).resolves.toEqual({
      ok: false,
      failure: 'invalid',
    })
    expect(writer.setDone).not.toHaveBeenCalled()
  })
})

describe('editing through the source that draws the object', () => {
  const TASK_TYPE = { kind: 'type', typeKey: 'task' } as const
  const OPEN_QUERY = { kind: 'query', queryId: 'q_open' } as const
  const target = { spaceId: 'sp_1', id: 'obj_2' }
  const day = { year: 2026, month: 8, day: 22 }
  const QUERY_PICKS: EventsSource = { ...OPEN_TASKS, from: 'start_date', to: 'end_date', done: 'finished' }

  test("ticks the Done checkbox of the source it is named through, the type's or the query's", async () => {
    const { setDone, writer } = await setup({ sources: [TASKS, QUERY_PICKS] })

    await setDone.execute({ ...target, source: OPEN_QUERY, done: true })
    expect(writer.setDone).toHaveBeenLastCalledWith(API_KEY, target, 'finished', true)

    await setDone.execute({ ...target, source: TASK_TYPE, done: true })
    expect(writer.setDone).toHaveBeenLastCalledWith(API_KEY, target, 'done', true)
  })

  test('writes the From and To of the source it is named through, for a move and for setting or clearing To', async () => {
    const { reschedule, writer } = await setup({ sources: [TASKS, QUERY_PICKS] })

    await reschedule.execute({ ...target, source: OPEN_QUERY, change: { kind: 'move', start: { day, minute: null } } })
    expect(writer.reschedule).toHaveBeenLastCalledWith(API_KEY, target, { start_date: Date.UTC(2026, 8, 22) })
    await reschedule.execute({ ...target, source: TASK_TYPE, change: { kind: 'move', start: { day, minute: null } } })
    expect(writer.reschedule).toHaveBeenLastCalledWith(API_KEY, target, { due_date: Date.UTC(2026, 8, 22) })

    await reschedule.execute({
      ...target,
      source: OPEN_QUERY,
      change: { kind: 'resize', end: { day: { ...day, day: 25 }, minute: null } },
    })
    expect(writer.reschedule).toHaveBeenLastCalledWith(API_KEY, target, { end_date: Date.UTC(2026, 8, 25) })
    await reschedule.execute({ ...target, source: OPEN_QUERY, change: { kind: 'clear-end' } })
    expect(writer.reschedule).toHaveBeenLastCalledWith(API_KEY, target, { end_date: null })
    await expect(reschedule.execute({ ...target, source: TASK_TYPE, change: { kind: 'clear-end' } })).resolves.toEqual(
      INVALID,
    )
  })

  test("holds the named source's copy of the object while the write is in flight", async () => {
    const pending = deferred<EventsWriteResult>()
    const queryCopy = { ...invoice, start: Date.UTC(2026, 8, 21) }
    const { reschedule, store } = await setup({
      sources: [TASKS, QUERY_PICKS],
      write: () => pending.promise,
      initial: { task: [invoice], q_open: [queryCopy] },
    })

    const moving = reschedule.execute({
      ...target,
      source: OPEN_QUERY,
      change: { kind: 'move', start: { day, minute: null } },
    })
    const held = objectsIn(store.shown()).filter(({ id }) => id === 'obj_2')
    // The type's copy is still drawn where Anytype has it; only the query's copy was moved.
    expect(held).toContainEqual(expect.objectContaining({ start: Date.UTC(2026, 8, 22) }))
    expect(held).toContainEqual(expect.objectContaining({ start: invoice.start }))
    pending.resolve(OK)
    await moving
  })

  test('refuses a source that is not chosen, or that does not bring the object, writing nothing', async () => {
    const { reschedule, setDone, writer } = await setup({ sources: [TASKS, QUERY_PICKS] })
    for (const source of [
      { kind: 'query', queryId: 'q_gone' },
      { kind: 'type', typeKey: 'meeting' },
    ] as const) {
      await expect(setDone.execute({ ...target, source, done: true })).resolves.toEqual({ ok: false, failure: 'gone' })
      await expect(
        reschedule.execute({ ...target, source, change: { kind: 'move', start: { day, minute: null } } }),
      ).resolves.toEqual({ ok: false, failure: 'gone' })
    }
    expect(writer.setDone).not.toHaveBeenCalled()
    expect(writer.reschedule).not.toHaveBeenCalled()
  })
})
