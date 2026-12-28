import type { CalendarEvent, CalendarSource, Space } from '@renderer/types'
import { describe, expect, test } from 'vitest'
import {
  addDays,
  buildMonthGrid,
  buildWeek,
  chunkWeeks,
  dateLabel,
  dateOptions,
  dayLabel,
  daysBetween,
  eventHue,
  eventsOnDay,
  formatNumber,
  formatTime,
  indexBy,
  isoDate,
  isoWeekNumber,
  isWeekendColumn,
  longDate,
  mappingIn,
  minutesOf,
  monthLabel,
  offeredMapping,
  offersDates,
  parseMinutes,
  parseTime,
  queriesInSpace,
  rangeLabel,
  shortDate,
  spacesByKeys,
  timeOfMinute,
  typesInSpace,
  weekdayAt,
  weekdayNames,
  weekdaysFrom,
  weekNumberOf,
  withDates,
} from './calendar'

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

describe('buildMonthGrid', () => {
  test('pads a month that starts after Monday with the previous month', () => {
    // February 2024: 1 Feb is a Thursday, so the grid borrows Mon-Wed from January.
    const grid = buildMonthGrid(2024, 1)
    expect(grid.slice(0, 3)).toEqual([
      { day: 29, date: '2024-01-29', outside: true },
      { day: 30, date: '2024-01-30', outside: true },
      { day: 31, date: '2024-01-31', outside: true },
    ])
    expect(grid[3]).toEqual({ day: 1, date: '2024-02-01', outside: false })
    expect(grid.at(-1)).toEqual({ day: 3, date: '2024-03-03', outside: true })
    expect(grid).toHaveLength(35)
  })

  test('starts on Monday with no leading days, and pads a full last row', () => {
    // September 2025: 1 Sep is a Monday; 30 days leaves the grid 2 short of a full row.
    const grid = buildMonthGrid(2025, 8)
    expect(grid[0]).toEqual({ day: 1, date: '2025-09-01', outside: false })
    expect(grid.slice(30).map(({ day, outside }) => ({ day, outside }))).toEqual([
      { day: 1, outside: true },
      { day: 2, outside: true },
      { day: 3, outside: true },
      { day: 4, outside: true },
      { day: 5, outside: true },
    ])
    expect(grid).toHaveLength(35)
  })

  test('dates the borrowed days across a year change', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const grid = buildMonthGrid(2026, 11)
    expect(grid[0]).toEqual({ day: 30, date: '2026-11-30', outside: true })
    expect(grid.at(-1)).toEqual({ day: 3, date: '2027-01-03', outside: true })
  })

  test('grows to six rows when the month needs them', () => {
    // August 2026 starts on a Saturday and has 31 days.
    expect(buildMonthGrid(2026, 7)).toHaveLength(42)
  })

  test('every row is 7 long', () => {
    const grid = buildMonthGrid(2024, 1)
    expect(grid.length % 7).toBe(0)
  })
})

describe('chunkWeeks', () => {
  test('splits the days into rows of seven, in order', () => {
    const days = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
    expect(chunkWeeks(days)).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [8, 9, 10, 11, 12, 13, 14],
    ])
  })
})

describe('weekdayAt', () => {
  test('counts on from the week start, Monday being 0', () => {
    expect(weekdayAt(0, 2)).toBe(2)
    expect(weekdayAt(6, 0)).toBe(6)
    expect(weekdayAt(6, 1)).toBe(0)
  })
})

describe('buildMonthGrid with another week start', () => {
  test('starts the first row on a Sunday', () => {
    // February 2024: 1 Feb is a Thursday, so a Sunday-first grid borrows Sun-Wed from January.
    const grid = buildMonthGrid(2024, 1, 6)
    expect(grid[0]).toEqual({ day: 28, date: '2024-01-28', outside: true })
    expect(grid[4]).toEqual({ day: 1, date: '2024-02-01', outside: false })
    expect(grid).toHaveLength(35)
  })

  test('adds no padding when the month starts on the week start', () => {
    // 1 Feb 2024 is a Thursday.
    expect(buildMonthGrid(2024, 1, 3)[0].date).toBe('2024-02-01')
  })
})

describe('weekdayNames', () => {
  test('gives Monday-first names in the requested style and locale', () => {
    expect(weekdayNames('en', 'short')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(weekdayNames('en', 'long')).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ])
    expect(weekdayNames('es', 'long')[0]).toBe('lunes')
    expect(weekdayNames('gl', 'long')[0]).toBe('luns')
  })
})

describe('weekdaysFrom and isWeekendColumn', () => {
  test('rotates the weekdays to start on the given day', () => {
    expect(weekdaysFrom(0, 'en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(weekdaysFrom(6, 'en')).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
  })

  test('marks Saturday and Sunday wherever they fall', () => {
    expect([0, 1, 2, 3, 4, 5, 6].filter((c) => isWeekendColumn(6, c))).toEqual([0, 6])
    expect([0, 1, 2, 3, 4, 5, 6].filter((c) => isWeekendColumn(0, c))).toEqual([5, 6])
  })
})

describe('eventsOnDay', () => {
  const base = { title: '', type: TASK.key, space: 'sp_1', rank: 0, allDay: true, details: [] }
  const single: CalendarEvent = { ...base, id: '1', date: '2026-09-05' }
  const range: CalendarEvent = {
    ...base,
    id: '2',
    date: '2026-09-05',
    until: '2026-09-08',
  }
  const intoOctober: CalendarEvent = {
    ...base,
    id: '3',
    date: '2026-09-29',
    until: '2026-10-02',
  }

  test('matches a single-day event only on its day', () => {
    expect(eventsOnDay([single], '2026-09-05')).toEqual([single])
    expect(eventsOnDay([single], '2026-09-06')).toEqual([])
  })

  test('matches a ranged event across its whole span', () => {
    expect(eventsOnDay([range], '2026-09-05')).toEqual([range])
    expect(eventsOnDay([range], '2026-09-07')).toEqual([range])
    expect(eventsOnDay([range], '2026-09-08')).toEqual([range])
    expect(eventsOnDay([range], '2026-09-04')).toEqual([])
    expect(eventsOnDay([range], '2026-09-09')).toEqual([])
  })

  test('matches a range on both sides of a month edge', () => {
    expect(eventsOnDay([intoOctober], '2026-09-30')).toEqual([intoOctober])
    expect(eventsOnDay([intoOctober], '2026-10-01')).toEqual([intoOctober])
    expect(eventsOnDay([intoOctober], '2026-10-03')).toEqual([])
  })

  const timed = (date: string, until: string, end: string): CalendarEvent => ({
    ...base,
    id: '5',
    date,
    until,
    time: '20:00',
    end,
    allDay: false,
  })

  test('leaves a timed range that ends at midnight off the day it ends on', () => {
    const evening = timed('2026-09-07', '2026-09-08', '00:00')
    expect(eventsOnDay([evening], '2026-09-07')).toEqual([evening])
    expect(eventsOnDay([evening], '2026-09-08')).toEqual([])
  })

  test('keeps the earlier days of a longer range that ends at midnight', () => {
    const range = timed('2026-09-07', '2026-09-09', '00:00')
    expect(eventsOnDay([range], '2026-09-08')).toEqual([range])
    expect(eventsOnDay([range], '2026-09-09')).toEqual([])
  })

  test('keeps the end day of a range ending at any other time, or all day', () => {
    const late = timed('2026-09-07', '2026-09-08', '00:15')
    const allDay: CalendarEvent = { ...timed('2026-09-07', '2026-09-08', '00:00'), allDay: true }
    expect(eventsOnDay([late, allDay], '2026-09-08')).toEqual([late, allDay])
  })

  test('matches a range that ends on its start day', () => {
    const sameDay: CalendarEvent = {
      ...base,
      id: '4',
      date: '2026-09-05',
      until: '2026-09-05',
    }
    expect(eventsOnDay([sameDay], '2026-09-05')).toEqual([sameDay])
  })
})

describe('isoDate', () => {
  test('zero-pads month and day', () => {
    expect(isoDate(2024, 0, 5)).toBe('2024-01-05')
  })

  test('leaves double-digit month and day alone', () => {
    expect(isoDate(2024, 10, 23)).toBe('2024-11-23')
  })
})

describe('longDate', () => {
  test('spells out the month name', () => {
    expect(longDate('2024-01-05', 'en')).toBe('January 5, 2024')
    expect(longDate('2026-12-31', 'en')).toBe('December 31, 2026')
  })

  test('follows the given locale', () => {
    expect(longDate('2024-01-05', 'es')).toBe('5 de enero de 2024')
  })
})

describe('shortDate', () => {
  test('abbreviates the weekday and month, with no year', () => {
    expect(shortDate('2024-01-05', 'en')).toBe('Fri, Jan 5')
    expect(shortDate('2026-12-31', 'en')).toBe('Thu, Dec 31')
  })

  test('follows the given locale', () => {
    expect(shortDate('2024-01-05', 'es')).toBe('vie, 5 ene')
  })
})

describe('monthLabel', () => {
  test('names the month and year', () => {
    expect(monthLabel(2027, 0, 'en')).toBe('January 2027')
  })

  test('follows the given locale', () => {
    expect(monthLabel(2026, 8, 'es')).toBe('septiembre de 2026')
    expect(monthLabel(2026, 8, 'gl')).toBe('setembro de 2026')
  })
})

describe('indexBy', () => {
  test('keys items by their key field', () => {
    const other: CalendarSource = { ...TASK, key: 'sp_1:project' }
    const map = indexBy([TASK, other])
    expect(map.get(TASK.key)).toBe(TASK)
    expect(map.get(other.key)).toBe(other)
    expect(map.size).toBe(2)
  })
})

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

describe('formatNumber', () => {
  test("writes a number the locale's way", () => {
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5')
    expect(formatNumber(1234.5, 'es')).toBe(new Intl.NumberFormat('es').format(1234.5))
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

describe('dateOptions', () => {
  test('maps each date property to an option', () => {
    expect(dateOptions(TASK)).toEqual([
      { value: 'due_date', label: 'Due date' },
      { value: 'start_date', label: 'Start date' },
    ])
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

describe('weekNumberOf', () => {
  test('numbers a row by its Thursday, whatever day it starts on', () => {
    const rowFrom = (start: string) => Array.from({ length: 7 }, (_, column) => ({ date: addDays(start, column) }))
    expect(weekNumberOf(rowFrom('2026-09-21'), 0)).toBe(39)
    expect(weekNumberOf(rowFrom('2026-09-20'), 6)).toBe(39)
    expect(weekNumberOf(rowFrom('2026-09-19'), 5)).toBe(39)
  })
})

describe('isoWeekNumber', () => {
  test('counts ordinary weeks from Monday', () => {
    expect(isoWeekNumber('2026-09-21')).toBe(39)
    expect(isoWeekNumber('2026-09-27')).toBe(39)
    expect(isoWeekNumber('2026-09-28')).toBe(40)
  })

  test("puts the days before the first Thursday in the previous year's last week", () => {
    expect(isoWeekNumber('2021-01-01')).toBe(53)
    expect(isoWeekNumber('2021-01-03')).toBe(53)
    expect(isoWeekNumber('2021-01-04')).toBe(1)
  })

  test("puts the last days of December in week 1 when their week holds January's first Thursday", () => {
    expect(isoWeekNumber('2024-12-29')).toBe(52)
    expect(isoWeekNumber('2024-12-30')).toBe(1)
    expect(isoWeekNumber('2025-12-29')).toBe(1)
  })
})

describe('formatTime', () => {
  test('leaves a 24-hour time zero-padded', () => {
    expect(formatTime('13:05', '24h', 'en')).toBe('13:05')
    expect(formatTime('09:00', '24h', 'en')).toBe('09:00')
  })

  test('draws afternoon hours as PM', () => {
    expect(formatTime('13:05', '12h', 'en')).toBe('1:05 PM')
    expect(formatTime('12:00', '12h', 'en')).toBe('12:00 PM')
  })

  test('draws midnight as 12 AM and the morning as AM', () => {
    expect(formatTime('00:30', '12h', 'en')).toBe('12:30 AM')
    expect(formatTime('09:00', '12h', 'en')).toBe('9:00 AM')
  })

  test('follows the given locale', () => {
    expect(formatTime('13:05', '12h', 'es')).toContain('1:05')
  })
})

describe('addDays', () => {
  test('moves within a month, and across one', () => {
    expect(addDays('2026-09-14', 3)).toBe('2026-09-17')
    expect(addDays('2026-09-30', 1)).toBe('2026-10-01')
    expect(addDays('2026-10-01', -1)).toBe('2026-09-30')
  })

  test('crosses the turn of the year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  test('stays put for no shift', () => {
    expect(addDays('2026-09-14', 0)).toBe('2026-09-14')
  })
})

describe('buildWeek', () => {
  // 2026-09-23 is a Wednesday.
  test("opens on the user's own first day of the week", () => {
    expect(buildWeek('2026-09-23', 0).map((day) => day.date)).toEqual([
      '2026-09-21',
      '2026-09-22',
      '2026-09-23',
      '2026-09-24',
      '2026-09-25',
      '2026-09-26',
      '2026-09-27',
    ])
    expect(buildWeek('2026-09-23', 6)[0]?.date).toBe('2026-09-20')
  })

  test('straddles a month, and a year', () => {
    expect(buildWeek('2026-10-01', 0).map((day) => day.date)).toEqual([
      '2026-09-28',
      '2026-09-29',
      '2026-09-30',
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
    ])
    expect(buildWeek('2027-01-01', 0)[0]?.date).toBe('2026-12-28')
  })

  test('borrows nothing: every day of a week is its own', () => {
    expect(buildWeek('2026-10-01', 0).every((day) => !day.outside)).toBe(true)
  })
})

describe('dayLabel', () => {
  test('spells the weekday out', () => {
    expect(dayLabel('2026-09-23', 'en')).toBe('Wednesday, September 23, 2026')
  })
})

describe('rangeLabel', () => {
  // Intl separates a range with thin spaces around the dash, which are not worth asserting.
  const label = (start: string, end: string): string => rangeLabel(start, end, 'en').replace(/\s+/g, ' ')

  test('names the month once for a week inside one', () => {
    expect(label('2026-09-21', '2026-09-27')).toBe('Sep 21 – 27, 2026')
  })

  test('names both months for a week that straddles two', () => {
    expect(label('2026-09-28', '2026-10-04')).toBe('Sep 28 – Oct 4, 2026')
  })

  test('names both years across New Year', () => {
    expect(label('2026-12-28', '2027-01-03')).toBe('Dec 28, 2026 – Jan 3, 2027')
  })

  test("spans an agenda's fourteen days", () => {
    expect(label('2026-10-21', '2026-11-03')).toBe('Oct 21 – Nov 3, 2026')
  })
})

describe('daysBetween', () => {
  test('counts calendar days, across months, years and changes of the clocks', () => {
    expect(daysBetween('2026-09-14', '2026-09-16')).toBe(2)
    expect(daysBetween('2026-09-16', '2026-09-14')).toBe(-2)
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
  })
})

describe('parseTime', () => {
  test('reads a 24-hour time, with or without a separator or minutes', () => {
    expect(parseTime('9')).toBe('09:00')
    expect(parseTime('09:30')).toBe('09:30')
    expect(parseTime(' 930 ')).toBe('09:30')
    expect(parseTime('21.05')).toBe('21:05')
    expect(parseTime('0:00')).toBe('00:00')
  })

  test('reads a 12-hour time the way formatTime draws it, in each locale', () => {
    for (const locale of ['en', 'es', 'gl']) {
      for (const time of ['00:15', '09:30', '12:00', '23:45']) {
        expect(parseTime(formatTime(time, '12h', locale))).toBe(time)
      }
    }
    expect(parseTime('9pm')).toBe('21:00')
    expect(parseTime('12 a. m.')).toBe('00:00')
  })

  test('reads nothing out of range or not a time', () => {
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('9:60')).toBeNull()
    expect(parseTime('13 pm')).toBeNull()
    expect(parseTime('0 am')).toBeNull()
    expect(parseTime('')).toBeNull()
    expect(parseTime('noon')).toBeNull()
  })
})

describe('parseMinutes', () => {
  test('counts the minutes from midnight', () => {
    expect(parseMinutes('09:30')).toBe(570)
    expect(parseMinutes('00:00')).toBe(0)
  })

  test('reads no time from an emptied input, rather than midnight', () => {
    expect(parseMinutes('')).toBeNull()
  })
})

describe('minutesOf', () => {
  test('takes an absent time for midnight', () => {
    expect(minutesOf(undefined)).toBe(0)
    expect(minutesOf('23:45')).toBe(1425)
  })
})

test('timeOfMinute writes minutes from midnight as HH:MM', () => {
  expect(timeOfMinute(0)).toBe('00:00')
  expect(timeOfMinute(9 * 60 + 5)).toBe('09:05')
})
