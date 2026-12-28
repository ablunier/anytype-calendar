/* Pure helpers over data the caller already holds. Calendar dates are local `YYYY-MM-DD`
 * strings, so they compare in order as strings.
 *
 * Recurrence is deliberately absent; overlap is resolved into lanes by `month-layout.ts`.
 */

import type {
  CalendarEvent,
  CalendarSource,
  CategoryHue,
  DateMapping,
  DayColumn,
  MonthCell,
  Space,
} from '@renderer/types'

const FIRST_WEEKEND_INDEX = 5

/** A Monday, used only to read weekday names off `Intl.DateTimeFormat` in order. */
const REFERENCE_MONDAY = Date.UTC(2024, 0, 1)

/**
 * Electron bundles Chromium's own ICU data, not Node's — and unlike `es`, Chromium's copy
 * carries no data for `gl` at all: every `Intl` call for it silently falls back to Chromium's
 * default locale instead of throwing (confirmed via `Intl.DateTimeFormat.supportedLocalesOf`,
 * which comes back empty for `gl`/`gl-ES`). This table is Galician's calendar vocabulary,
 * used only when `Intl` itself cannot supply it.
 */
const GALICIAN_CALENDAR = {
  months: [
    'xaneiro',
    'febreiro',
    'marzo',
    'abril',
    'maio',
    'xuño',
    'xullo',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'decembro',
  ],
  monthsShort: ['xan.', 'feb.', 'mar.', 'abr.', 'maio', 'xuño', 'xul.', 'ago.', 'set.', 'out.', 'nov.', 'dec.'],
  weekdaysLong: ['luns', 'martes', 'mércores', 'xoves', 'venres', 'sábado', 'domingo'],
  weekdaysShort: ['luns', 'mar.', 'mér.', 'xov.', 'ven.', 'sáb.', 'dom.'],
  meridiem: { am: 'a.m.', pm: 'p.m.' },
}

const localeSupport = new Map<string, boolean>()
const numberLocaleSupport = new Map<string, boolean>()

function supportsLocale(locale: string): boolean {
  let supported = localeSupport.get(locale)
  if (supported === undefined) {
    supported = Intl.DateTimeFormat.supportedLocalesOf([locale]).length > 0
    localeSupport.set(locale, supported)
  }
  return supported
}

function usesGalicianFallback(locale: string): boolean {
  return locale === 'gl' && !supportsLocale(locale)
}

/** Monday first, in `locale`'s own names — e.g. `style: 'long'` gives `WEEKDAY_NAMES`'s old role. */
export function weekdayNames(locale: string, style: 'short' | 'long'): string[] {
  if (usesGalicianFallback(locale)) {
    return style === 'long' ? GALICIAN_CALENDAR.weekdaysLong : GALICIAN_CALENDAR.weekdaysShort
  }
  const format = new Intl.DateTimeFormat(locale, { weekday: style, timeZone: 'UTC' })
  return Array.from({ length: 7 }, (_, day) => format.format(new Date(REFERENCE_MONDAY + day * 86_400_000)))
}

/** The weekday (Monday is 0) shown in `column` of a week that starts on `weekStart`. */
export function weekdayAt(weekStart: number, column: number): number {
  return (weekStart + column) % 7
}

export function weekdaysFrom(weekStart: number, locale: string): string[] {
  const names = weekdayNames(locale, 'short')
  return names.map((_, column) => names[weekdayAt(weekStart, column)])
}

export function isWeekendColumn(weekStart: number, column: number): boolean {
  return weekdayAt(weekStart, column) >= FIRST_WEEKEND_INDEX
}

/**
 * The 7-column grid for a month, padded with the adjacent months' days so the first row
 * starts on `weekStart` and the last row is full.
 */
export function buildMonthGrid(year: number, month: number, weekStart = 0): MonthCell[] {
  const shift = (new Date(year, month, 1).getDay() + 6 - weekStart) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const length = Math.ceil((shift + daysInMonth) / 7) * 7
  return Array.from({ length }, (_, index) => {
    const date = new Date(year, month, 1 - shift + index)
    return {
      day: date.getDate(),
      date: isoDate(date.getFullYear(), date.getMonth(), date.getDate()),
      outside: date.getMonth() !== month,
    }
  })
}

export function chunkWeeks<T>(days: T[]): T[][] {
  const weeks: T[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  return weeks
}

/** `date` is `YYYY-MM-DD`. Counted in calendar days, so a change of clocks never shifts it. */
export function addDays(date: string, delta: number): string {
  const [year, month = 1, day = 1] = date.split('-').map(Number)
  const moved = new Date(year, month - 1, day + delta)
  moved.setFullYear(year, month - 1, day + delta)
  return isoDate(moved.getFullYear(), moved.getMonth(), moved.getDate())
}

/** Days from `from` to `to`, both `YYYY-MM-DD`; negative when `to` comes first. */
export function daysBetween(from: string, to: string): number {
  const utc = (date: string): number => {
    const [year, month = 1, day = 1] = date.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((utc(to) - utc(from)) / 86_400_000)
}

/** The seven days of the week holding `date`, from the user's own first day of the week. */
export function buildWeek(date: string, weekStart = 0): DayColumn[] {
  const [year, month = 1, day = 1] = date.split('-').map(Number)
  // getDay() is Sunday 0; weekStart is Monday 0.
  const back = (new Date(year, month - 1, day).getDay() + 6 - weekStart) % 7
  const first = addDays(date, -back)
  // Every day of a week view is its own — nothing is borrowed from a neighbouring month.
  return Array.from({ length: 7 }, (_, index) => ({ date: addDays(first, index), outside: false }))
}

/**
 * The ISO 8601 week (Monday first, week 1 holds the year's first Thursday) of a `YYYY-MM-DD`
 * date. Worked out in UTC so a daylight-saving change never moves the day.
 */
export function isoWeekNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  const thursday = new Date(Date.UTC(year, month - 1, day))
  thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7))
  const dayMs = 24 * 60 * 60 * 1000
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  return Math.ceil(((thursday.getTime() - yearStart) / dayMs + 1) / 7)
}

/** A row that starts before Monday spans two ISO weeks; its Thursday decides which one it shows. */
export function weekNumberOf(week: { date: string }[], weekStart: number): number {
  return isoWeekNumber(week[(10 - weekStart) % 7].date)
}

/** `date` is `YYYY-MM-DD`. A range matches every date from its start to `lastDayOf` it. */
export function eventsOnDay(events: CalendarEvent[], date: string): CalendarEvent[] {
  return events.filter((event) => event.date <= date && date <= lastDayOf(event))
}

/**
 * The last day the object takes any of. A timed range that ends at midnight holds none of the
 * day it ends on: subscribed calendars often end an evening that way.
 */
export function lastDayOf(event: CalendarEvent): string {
  const until = event.until ?? event.date
  return endsAtMidnight(event) ? addDays(until, -1) : until
}

export function endsAtMidnight(event: CalendarEvent): boolean {
  return !event.allDay && event.until !== undefined && event.until > event.date && event.end === '00:00'
}

export function isoDate(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

/** `date` is `YYYY-MM-DD`. */
export function longDate(date: string, locale: string): string {
  const [year, month = 1, day] = date.split('-').map(Number)
  if (usesGalicianFallback(locale)) {
    return `${day} de ${GALICIAN_CALENDAR.months[month - 1]} de ${year}`
  }
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  return format.format(new Date(year, month - 1, day))
}

/** `date` is `YYYY-MM-DD`. Weekday and month abbreviated, e.g. `Fri, Sep 4`; no year. */
export function shortDate(date: string, locale: string): string {
  const [year, month = 1, day] = date.split('-').map(Number)
  if (usesGalicianFallback(locale)) {
    const weekday = GALICIAN_CALENDAR.weekdaysShort[(new Date(year, month - 1, day).getDay() + 6) % 7]
    return `${weekday}, ${day} de ${GALICIAN_CALENDAR.monthsShort[month - 1]}`
  }
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' })
  return format.format(new Date(year, month - 1, day))
}

export function monthLabel(year: number, month: number, locale: string): string {
  if (usesGalicianFallback(locale)) return `${GALICIAN_CALENDAR.months[month]} de ${year}`
  const format = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  return format.format(new Date(year, month, 1))
}

/** `date` is `YYYY-MM-DD`. The weekday spelled out, e.g. `Wednesday, 23 September 2026`. */
export function dayLabel(date: string, locale: string): string {
  const [year, month = 1, day = 1] = date.split('-').map(Number)
  if (usesGalicianFallback(locale)) {
    const weekday = GALICIAN_CALENDAR.weekdaysLong[(new Date(year, month - 1, day).getDay() + 6) % 7]
    return `${weekday}, ${day} de ${GALICIAN_CALENDAR.months[month - 1]} de ${year}`
  }
  const format = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return format.format(new Date(year, month - 1, day))
}

/**
 * The range a week or an agenda covers, `YYYY-MM-DD` both ends. `formatRange` says only what
 * changes between the two dates — the month once when the range sits inside one, twice when it
 * straddles two, the year twice only across New Year — in the locale's own order.
 */
export function rangeLabel(start: string, end: string, locale: string): string {
  const [startYear, startMonth = 1, startDay = 1] = start.split('-').map(Number)
  const [endYear, endMonth = 1, endDay = 1] = end.split('-').map(Number)
  const from = new Date(startYear, startMonth - 1, startDay)
  const to = new Date(endYear, endMonth - 1, endDay)

  if (usesGalicianFallback(locale)) {
    const month = (index: number): string => GALICIAN_CALENDAR.monthsShort[index - 1] ?? ''
    const head =
      startYear !== endYear
        ? `${startDay} de ${month(startMonth)} de ${startYear}`
        : startMonth === endMonth
          ? `${startDay}`
          : `${startDay} de ${month(startMonth)}`
    return `${head}–${endDay} de ${month(endMonth)} de ${endYear}`
  }

  const format = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return format.formatRange(from, to)
}

export function indexBy<T extends { key: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.key, item]))
}

/** The space's types, leaving out its queries. */
export function typesInSpace(types: CalendarSource[], spaceKey: string): CalendarSource[] {
  return types.filter((type) => type.space === spaceKey && type.query === undefined)
}

export function queriesInSpace(types: CalendarSource[], spaceKey: string): CalendarSource[] {
  return types.filter((type) => type.space === spaceKey && type.query !== undefined)
}

export function viewOptions(type: CalendarSource): { value: string; label: string }[] {
  return (type.query?.views ?? []).map(({ key, label }) => ({ value: key, label }))
}

/** Its colour-by option's hue, else its type's; neutral for a type no longer read. */
export function eventHue(event: CalendarEvent, type: CalendarSource | undefined): CategoryHue {
  return event.category ?? type?.category ?? 'graphite'
}

/** Falls back to the key for a property the type no longer has. */
export function dateLabel(type: CalendarSource, key: string): string {
  return type.props.find((prop) => prop.key === key)?.label ?? key
}

/** False when the mapping names a date the type does not have, e.g. one a re-read took away. */
export function offersDates(type: CalendarSource, { from, to }: DateMapping): boolean {
  const offers = (key: string): boolean => type.props.some((prop) => prop.key === key)
  return offers(from) && (to === null || offers(to))
}

/**
 * The mapping as the type can still draw it: null when it names a date the type does not have,
 * colouring by nothing when the property it colours by is gone, a query's first view when the
 * one it names is gone, no Done or Location when the property picked is gone, and a panel
 * without the properties that are — none alone is reason to forget the dates. The mapping
 * itself when the type offers all of it.
 */
export function offeredMapping(type: CalendarSource, mapping: DateMapping): DateMapping | null {
  if (!offersDates(type, mapping)) return null
  const { colourBy, view, panel, done, location } = mapping
  const has = (properties: readonly { key: string }[], key: string | null): boolean =>
    key === null || properties.some((property) => property.key === key)
  const offersColour = has(type.selects, colourBy)
  // A type has no views, so the one a query names is kept only while the query has it.
  const offersView = view === null || type.query?.views.some((option) => option.key === view) === true
  const offersDone = has(type.checkboxes, done)
  const offersLocation = has(type.texts, location)
  const offersPanel = panel.every((key) => has(type.panelProps, key))
  if (offersColour && offersView && offersDone && offersLocation && offersPanel) return mapping
  return {
    ...mapping,
    ...(offersColour ? {} : { colourBy: null }),
    ...(offersView ? {} : { view: null }),
    ...(offersDone ? {} : { done: null }),
    ...(offersLocation ? {} : { location: null }),
    ...(offersPanel ? {} : { panel: panel.filter((key) => has(type.panelProps, key)) }),
  }
}

/**
 * How `type` is drawn: its entry in `dates`, or its own mapping. A query with no entry shows in
 * its panel what its type's entry does, and is ticked done and placed by the same properties.
 */
export function mappingIn(dates: Record<string, DateMapping>, type: CalendarSource): DateMapping {
  const own = dates[type.key]
  if (own) return own
  const { from, to, includesTime, colourBy, panel, done, location } = type
  const mapping: DateMapping = { from, to, includesTime, colourBy, panel, done, location, view: null }
  const ofType = type.query && dates[type.query.typeKey]
  return ofType ? { ...mapping, panel: ofType.panel, done: ofType.done, location: ofType.location } : mapping
}

/** Each type with the dates in `dates` where it has an entry, and its own where it has none. */
export function withDates(types: CalendarSource[], dates: Record<string, DateMapping>): CalendarSource[] {
  return types.map((type) => {
    const mapping = dates[type.key]
    return mapping
      ? {
          ...type,
          from: mapping.from,
          to: mapping.to,
          includesTime: mapping.includesTime,
          colourBy: mapping.colourBy,
        }
      : type
  })
}

export function dateOptions(type: CalendarSource): { value: string; label: string }[] {
  return type.props.map(({ key, label }) => ({ value: key, label }))
}

export function colourOptions(type: CalendarSource): { value: string; label: string }[] {
  return type.selects.map(({ key, label }) => ({ value: key, label }))
}

export function doneOptions(type: CalendarSource): { value: string; label: string }[] {
  return type.checkboxes.map(({ key, label }) => ({ value: key, label }))
}

export function locationOptions(type: CalendarSource): { value: string; label: string }[] {
  return type.texts.map(({ key, label }) => ({ value: key, label }))
}

/** Falls back to the key for a property the type no longer has. */
export function panelLabel(type: CalendarSource, key: string): string {
  return type.panelProps.find((prop) => prop.key === key)?.label ?? key
}

export function spacesByKeys(spaces: Space[], keys: string[]): Space[] {
  return spaces.filter((space) => keys.includes(space.key))
}

/**
 * As Galician writes it: `.` between thousands, from four digits up, and `,` before decimals.
 * Chromium carries no Galician number data either, so it is spelled out from English's.
 */
export function formatNumber(value: number, locale: string): string {
  if (!usesGalicianNumberFallback(locale)) return new Intl.NumberFormat(locale).format(value)
  return new Intl.NumberFormat('en').format(value).replace(/[,.]/g, (mark) => (mark === ',' ? '.' : ','))
}

function usesGalicianNumberFallback(locale: string): boolean {
  if (locale !== 'gl') return false
  let supported = numberLocaleSupport.get(locale)
  if (supported === undefined) {
    supported = Intl.NumberFormat.supportedLocalesOf([locale]).length > 0
    numberLocaleSupport.set(locale, supported)
  }
  return !supported
}

/** `HH:MM` in local time, drawn the way the user chose to read the clock. */
export function formatTime(time: string, format: '24h' | '12h', locale: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  if (format === '24h') return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  if (usesGalicianFallback(locale)) {
    const meridiem = hours < 12 ? GALICIAN_CALENDAR.meridiem.am : GALICIAN_CALENDAR.meridiem.pm
    return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${meridiem}`
  }
  const formatter = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  })
  return formatter.format(new Date(Date.UTC(1970, 0, 1, hours, minutes)))
}

/**
 * A time typed in, as `HH:MM`, or null when it reads as none. Takes either clock whichever
 * format is set, so what `formatTime` drew can be typed back in any locale: `9`, `0930`,
 * `9:30`, `21.30`, `9:30 pm`, `9:30 p. m.`.
 */
export function parseTime(text: string): string | null {
  const match = /^(\d{1,2})(?:[:h]?(\d{2}))?(am|pm|a|p)?$/.exec(text.toLowerCase().replace(/[\s.]/g, ''))
  if (!match) return null
  const [, hourText = '', minuteText = '0', meridiem] = match
  let hours = Number(hourText)
  const minutes = Number(minuteText)
  if (minutes > 59) return null
  if (meridiem === undefined) {
    if (hours > 23) return null
  } else {
    if (hours < 1 || hours > 12) return null
    hours = (hours % 12) + (meridiem.startsWith('p') ? 12 : 0)
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export const MINUTES_PER_DAY = 1440

/** `HH:MM` to minutes from midnight, or null when there is none, as in an emptied input. */
export function parseMinutes(time: string): number | null {
  const [hours = Number.NaN, minutes = Number.NaN] = time.split(':').map(Number)
  const total = hours * 60 + minutes
  return Number.isNaN(total) ? null : total
}

/** `HH:MM` to minutes from midnight; an absent time is midnight. */
export function minutesOf(time: string | undefined): number {
  return parseMinutes(time ?? '') ?? 0
}

/** Minutes from midnight to `HH:MM`. */
export function timeOfMinute(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}
