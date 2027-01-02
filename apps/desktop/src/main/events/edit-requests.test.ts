import { describe, expect, test } from 'vitest'
import { toCreateRequest, toRescheduleRequest, toSetDoneRequest } from './edit-requests'

const source = { kind: 'type', typeKey: 'meeting' } as const
const day = { year: 2026, month: 8, day: 16 }

const BAD_SOURCES = [
  null,
  'sp_1:meeting',
  {},
  { kind: 'type' },
  { kind: 'type', typeKey: '' },
  { kind: 'type', queryId: 'q_1' },
  { kind: 'query', typeKey: 'meeting' },
  { kind: 'query', queryId: 7 },
  { kind: 'other', typeKey: 'meeting' },
]

describe('a reschedule', () => {
  test('keeps the ids and a well-formed change, and nothing else', () => {
    expect(
      toRescheduleRequest({
        spaceId: 'sp_1',
        id: 'obj_1',
        source,
        change: { kind: 'move', start: { day, minute: 600 } },
        extra: true,
      }),
    ).toEqual({ spaceId: 'sp_1', id: 'obj_1', source, change: { kind: 'move', start: { day, minute: 600 } } })
  })

  test('takes a pulled start', () => {
    const change = { kind: 'resize-start', start: { day, minute: null } } as const
    expect(toRescheduleRequest({ spaceId: 'sp_1', id: 'obj_1', source, change })).toEqual({
      spaceId: 'sp_1',
      id: 'obj_1',
      source,
      change,
    })
  })

  test('takes a cleared To, with nothing but its kind', () => {
    expect(
      toRescheduleRequest({
        spaceId: 'sp_1',
        id: 'obj_1',
        source,
        change: { kind: 'clear-end', end: { day, minute: 600 } },
      }),
    ).toEqual({ spaceId: 'sp_1', id: 'obj_1', source, change: { kind: 'clear-end' } })
  })

  test('refuses a missing id or a malformed change', () => {
    const change = { kind: 'move', start: { day, minute: 600 } }
    expect(toRescheduleRequest({ spaceId: 'sp_1', id: '', source, change })).toBeNull()
    expect(toRescheduleRequest({ id: 'obj_1', source, change })).toBeNull()
    expect(
      toRescheduleRequest({ spaceId: 'sp_1', id: 'obj_1', source, change: { kind: 'move', start: { day } } }),
    ).toBeNull()
    expect(toRescheduleRequest({ spaceId: 'sp_1', id: 'obj_1', source, change: { kind: 'resize' } })).toBeNull()
    expect(toRescheduleRequest('obj_1')).toBeNull()
  })

  test('refuses a missing or malformed source', () => {
    const request = { spaceId: 'sp_1', id: 'obj_1', change: { kind: 'move', start: { day, minute: 600 } } }
    expect(toRescheduleRequest(request)).toBeNull()
    for (const bad of BAD_SOURCES) expect(toRescheduleRequest({ ...request, source: bad })).toBeNull()
    expect(toRescheduleRequest({ ...request, source: { kind: 'query', queryId: 'q_1', extra: 1 } })).toEqual({
      ...request,
      source: { kind: 'query', queryId: 'q_1' },
    })
  })
})

describe('a creation', () => {
  test('takes a type, a name, which may be empty, and a slot', () => {
    const request = { spaceId: 'sp_1', typeKey: 'meeting', name: '', at: { day, minute: null } }
    expect(toCreateRequest(request)).toEqual(request)
  })

  test('refuses a name longer than Anytype takes, or no slot', () => {
    expect(
      toCreateRequest({ spaceId: 'sp_1', typeKey: 'meeting', name: 'x'.repeat(4097), at: { day, minute: null } }),
    ).toBeNull()
    expect(toCreateRequest({ spaceId: 'sp_1', typeKey: 'meeting', name: 'x' })).toBeNull()
    expect(toCreateRequest({ spaceId: 'sp_1', name: 'x', at: { day, minute: null } })).toBeNull()
  })

  test('takes a collection to add the object to, as a non-empty id', () => {
    const request = { spaceId: 'sp_1', typeKey: 'meeting', name: 'Retro', at: { day, minute: null } }
    expect(toCreateRequest({ ...request, collectionId: 'col_q4' })).toEqual({ ...request, collectionId: 'col_q4' })
    expect(toCreateRequest({ ...request, collectionId: '' })).toBeNull()
    expect(toCreateRequest({ ...request, collectionId: 42 })).toBeNull()
    expect(toCreateRequest({ ...request, collectionId: null })).toBeNull()
  })
})

describe('setting Done', () => {
  test('takes a boolean only', () => {
    expect(toSetDoneRequest({ spaceId: 'sp_1', id: 'obj_1', source, done: false })).toEqual({
      spaceId: 'sp_1',
      id: 'obj_1',
      source,
      done: false,
    })
    expect(toSetDoneRequest({ spaceId: 'sp_1', id: 'obj_1', source, done: 'yes' })).toBeNull()
  })

  test('refuses a missing or malformed source', () => {
    expect(toSetDoneRequest({ spaceId: 'sp_1', id: 'obj_1', done: true })).toBeNull()
    for (const bad of BAD_SOURCES)
      expect(toSetDoneRequest({ spaceId: 'sp_1', id: 'obj_1', source: bad, done: true })).toBeNull()
  })
})
