import type { CalendarEvent, CalendarSource, Space } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import {
  changedMapping,
  dateLabel,
  eventHue,
  mappingIn,
  offeredMapping,
  offersDates,
  queriesInSpace,
  settingOptions,
  sourcesOnCalendar,
  spacesByKeys,
  typesInSpace,
  viewOf,
  withDates,
} from './source-settings'

const TASK: CalendarSource = {
  key: 'sp_1:task',
  space: 'sp_1',
  label: 'Task',
  category: 'denim',
  icon: 'calendar',
  props: [
    { key: 'due_date', label: 'Due date' },
    { key: 'start_date', label: 'Start date' },
  ],
  selects: [{ key: 'priority', label: 'Priority' }],
  checkboxes: [{ key: 'done', label: 'Done' }],
  texts: [{ key: 'location', label: 'Location' }],
  panelProps: [
    { key: 'location', label: 'Location', format: 'text' },
    { key: 'project', label: 'Project', format: 'objects' },
  ],
  from: 'due_date',
  to: null,
  includesTime: false,
  colourBy: null,
  panel: [],
  done: 'done',
  location: null,
}

/** A mapping's fields beyond its dates and colour, as a type starts with them. */
const NO_DETAILS = { panel: [], done: null, location: null }

describe('typesInSpace and queriesInSpace', () => {
  const other: CalendarSource = { ...TASK, key: 'sp_2:task', space: 'sp_2' }
  const query: CalendarSource = {
    ...TASK,
    key: 'sp_1:query:q',
    query: { typeKey: 'sp_1:task', typeLabel: 'Task', views: [{ key: 'v', label: 'All' }] },
  }

  test("split the given space's types from its queries", () => {
    expect(typesInSpace([TASK, query, other], 'sp_1')).toEqual([TASK])
    expect(queriesInSpace([TASK, query, other], 'sp_1')).toEqual([query])
  })
})

describe('dateLabel', () => {
  test('returns the label of a known property', () => {
    expect(dateLabel(TASK, 'due_date')).toBe('Due date')
  })

  test('falls back to the key for a property the type no longer has', () => {
    expect(dateLabel(TASK, 'gone_date')).toBe('gone_date')
  })
})

describe('offersDates', () => {
  test('true for a from-only mapping the type still has', () => {
    expect(
      offersDates(TASK, { from: 'due_date', to: null, includesTime: false, colourBy: null, view: null, ...NO_DETAILS }),
    ).toBe(true)
  })

  test('true for a range whose both ends the type still has', () => {
    expect(
      offersDates(TASK, {
        from: 'due_date',
        to: 'start_date',
        includesTime: false,
        colourBy: null,
        view: null,
        ...NO_DETAILS,
      }),
    ).toBe(true)
  })

  test('false when the from property is gone', () => {
    expect(
      offersDates(TASK, {
        from: 'gone_date',
        to: null,
        includesTime: false,
        colourBy: null,
        view: null,
        ...NO_DETAILS,
      }),
    ).toBe(false)
  })

  test('false when the to property is gone', () => {
    expect(
      offersDates(TASK, {
        from: 'due_date',
        to: 'gone_date',
        includesTime: false,
        colourBy: null,
        view: null,
        ...NO_DETAILS,
      }),
    ).toBe(false)
  })
})

describe('offeredMapping', () => {
  const mapping = { from: 'due_date', to: null, includesTime: true, colourBy: 'priority', view: null, ...NO_DETAILS }

  test('is the mapping itself when the type offers all of it', () => {
    expect(offeredMapping(TASK, mapping)).toBe(mapping)
  })

  test('is null when a date is gone', () => {
    expect(offeredMapping(TASK, { ...mapping, from: 'gone_date' })).toBeNull()
  })

  test('keeps the dates but colours by nothing when the property it colours by is gone', () => {
    expect(offeredMapping(TASK, { ...mapping, colourBy: 'gone' })).toEqual({ ...mapping, colourBy: null })
  })

  test("keeps a view the query has, and reads the query's first once it is gone", () => {
    const query: CalendarSource = {
      ...TASK,
      query: { typeKey: 'sp_1:task', typeLabel: 'Task', views: [{ key: 'v_all', label: 'All' }] },
    }
    const viewed = { ...mapping, view: 'v_all', ...NO_DETAILS }
    expect(offeredMapping(query, viewed)).toBe(viewed)
    expect(offeredMapping(query, { ...viewed, view: 'v_gone', ...NO_DETAILS })).toEqual(mapping)
    expect(offeredMapping(TASK, viewed)).toEqual(mapping)
  })
})

describe('offeredMapping of Done, Location and the panel', () => {
  const mapping = {
    from: 'due_date',
    to: null,
    includesTime: false,
    colourBy: null,
    view: null,
    panel: ['project', 'location'],
    done: 'done',
    location: 'location',
  }

  test('is the mapping itself when the type has them all', () => {
    expect(offeredMapping(TASK, mapping)).toBe(mapping)
  })

  test('picks no Done or Location once the property picked is gone, keeping the dates', () => {
    expect(offeredMapping(TASK, { ...mapping, done: 'gone', location: 'gone' })).toEqual({
      ...mapping,
      done: null,
      location: null,
    })
  })

  test('leaves out of the panel the properties that are gone, keeping the order of the rest', () => {
    expect(offeredMapping(TASK, { ...mapping, panel: ['gone', 'project', 'location'] })?.panel).toEqual([
      'project',
      'location',
    ])
  })
})

describe('mappingIn', () => {
  const query: CalendarSource = {
    ...TASK,
    key: 'sp_1:query:q',
    query: { typeKey: TASK.key, typeLabel: 'Task', views: [{ key: 'v', label: 'All' }] },
  }
  const picked = {
    from: 'start_date',
    to: null,
    includesTime: true,
    colourBy: 'priority',
    view: null,
    panel: ['project'],
    done: null,
    location: 'location',
  }

  test("is the type's entry, or its own mapping", () => {
    expect(mappingIn({ [TASK.key]: picked }, TASK)).toBe(picked)
    expect(mappingIn({}, TASK)).toEqual({
      from: 'due_date',
      to: null,
      includesTime: false,
      colourBy: null,
      view: null,
      panel: [],
      done: 'done',
      location: null,
    })
  })

  test("starts a query on its type's panel, Done and Location, and on its own dates", () => {
    expect(mappingIn({ [TASK.key]: picked }, query)).toEqual({
      ...mappingIn({}, query),
      panel: ['project'],
      done: null,
      location: 'location',
    })
  })
})

describe('eventHue', () => {
  const event: CalendarEvent = {
    id: 'o',
    title: '',
    type: TASK.key,
    space: 'sp_1',
    rank: 0,
    date: '2026-09-01',
    allDay: true,
    details: [],
  }

  test("is the event's own hue, else its type's, else neutral", () => {
    expect(eventHue({ ...event, category: 'clay' }, TASK)).toBe('clay')
    expect(eventHue(event, TASK)).toBe('denim')
    expect(eventHue(event, undefined)).toBe('graphite')
  })
})

describe('withDates', () => {
  const other: CalendarSource = { ...TASK, key: 'sp_1:project' }

  test('gives a type with an entry those dates, and leaves the rest as they are', () => {
    const [task, project] = withDates([TASK, other], {
      'sp_1:task': {
        from: 'start_date',
        to: 'due_date',
        includesTime: true,
        colourBy: 'priority',
        view: null,
        ...NO_DETAILS,
      },
    })
    expect(task).toEqual({
      ...TASK,
      from: 'start_date',
      to: 'due_date',
      includesTime: true,
      colourBy: 'priority',
    })
    expect(project).toBe(other)
  })
})

describe('spacesByKeys', () => {
  const personal: Space = { key: 'sp_1', name: 'Personal' }
  const work: Space = { key: 'sp_2', name: 'Work' }

  test('keeps only the spaces whose key was picked', () => {
    expect(spacesByKeys([personal, work], ['sp_2'])).toEqual([work])
  })

  test('keeps original order regardless of the key order given', () => {
    expect(spacesByKeys([personal, work], ['sp_2', 'sp_1'])).toEqual([personal, work])
  })

  test('ignores a picked key with no matching space', () => {
    expect(spacesByKeys([personal], ['sp_9'])).toEqual([])
  })
})

describe('sourcesOnCalendar', () => {
  const selected = { spaceKeys: ['sp_1'], typeKeys: ['sp_1:task', 'sp_2:task'] }

  test('keeps a chosen Source', () => {
    expect(sourcesOnCalendar([TASK], selected)).toEqual([TASK])
  })

  test('leaves out a Source not chosen, though its space is', () => {
    expect(sourcesOnCalendar([{ ...TASK, key: 'sp_1:note' }], selected)).toEqual([])
  })

  test('leaves out a chosen Source whose space is not', () => {
    expect(sourcesOnCalendar([{ ...TASK, key: 'sp_2:task', space: 'sp_2' }], selected)).toEqual([])
  })

  test('keeps the order given', () => {
    const note = { ...TASK, key: 'sp_1:note' }
    const both = { spaceKeys: ['sp_1'], typeKeys: ['sp_1:task', 'sp_1:note'] }
    expect(sourcesOnCalendar([note, TASK], both)).toEqual([note, TASK])
  })
})

describe('settingOptions', () => {
  test("offers the Source's own properties for each setting, and no From as To", () => {
    expect(settingOptions(TASK, { from: 'due_date' })).toEqual({
      from: [
        { value: 'due_date', label: 'Due date' },
        { value: 'start_date', label: 'Start date' },
      ],
      to: [{ value: 'start_date', label: 'Start date' }],
      view: [],
      colourBy: [{ value: 'priority', label: 'Priority' }],
      done: [{ value: 'done', label: 'Done' }],
      location: [{ value: 'location', label: 'Location' }],
    })
  })

  test("offers a Query's views", () => {
    const query: CalendarSource = {
      ...TASK,
      query: { typeKey: 'sp_1:task', typeLabel: 'Task', views: [{ key: 'v_all', label: 'All' }] },
    }
    expect(settingOptions(query, { from: 'due_date' }).view).toEqual([{ value: 'v_all', label: 'All' }])
  })
})

describe('changedMapping', () => {
  const mapping = mappingIn({}, TASK)

  test('takes the change, leaving the rest', () => {
    expect(changedMapping(mapping, { to: 'start_date' })).toEqual({ ...mapping, to: 'start_date' })
  })

  test('drops a To that would be the From, whichever of the two changed', () => {
    expect(changedMapping(mapping, { to: 'due_date' }).to).toBeNull()
    expect(changedMapping({ ...mapping, to: 'start_date' }, { from: 'start_date' }).to).toBeNull()
  })
})

describe('viewOf', () => {
  const views = [
    { key: 'v_all', label: 'All' },
    { key: 'v_open', label: 'Open' },
  ]
  const query: CalendarSource = { ...TASK, query: { typeKey: 'sp_1:task', typeLabel: 'Task', views } }

  test('is the first view until another is picked', () => {
    expect(viewOf(query, null)).toEqual({ key: 'v_all', label: 'All' })
    expect(viewOf(query, 'v_open')).toEqual({ key: 'v_open', label: 'Open' })
  })

  test('is none for a type', () => {
    expect(viewOf(TASK, null)).toBeUndefined()
  })
})
