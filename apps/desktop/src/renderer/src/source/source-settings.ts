/* What Settings, onboarding and the calendar ask about Sources: how each is drawn, what its
 * settings can be, whether it is on the calendar, and which a space holds. */

import type {
  CalendarEvent,
  CalendarSelection,
  CalendarSource,
  CategoryHue,
  DateMapping,
  SourceChange,
  Space,
} from '@renderer/types'

export function isOnCalendar(
  source: Pick<CalendarSource, 'key' | 'space'>,
  { spaceKeys, typeKeys }: Pick<CalendarSelection, 'spaceKeys' | 'typeKeys'>,
): boolean {
  return typeKeys.includes(source.key) && spaceKeys.includes(source.space)
}

export function sourcesOnCalendar<T extends Pick<CalendarSource, 'key' | 'space'>>(
  sources: T[],
  selected: Pick<CalendarSelection, 'spaceKeys' | 'typeKeys'>,
): T[] {
  return sources.filter((source) => isOnCalendar(source, selected))
}

/** The space's types, leaving out its queries. */
export function typesInSpace(types: CalendarSource[], spaceKey: string): CalendarSource[] {
  return types.filter((type) => type.space === spaceKey && type.query === undefined)
}

export function queriesInSpace(types: CalendarSource[], spaceKey: string): CalendarSource[] {
  return types.filter((type) => type.space === spaceKey && type.query !== undefined)
}

export function spacesByKeys(spaces: Space[], keys: string[]): Space[] {
  return spaces.filter((space) => keys.includes(space.key))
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

/** A range from a date to itself is not a Selection main accepts, so it becomes one date. */
export function changedMapping(mapping: DateMapping, change: SourceChange): DateMapping {
  const changed = { ...mapping, ...change }
  return changed.to === changed.from ? { ...changed, to: null } : changed
}

export interface SettingOption {
  value: string
  label: string
}

const optionsOf = (items: readonly { key: string; label: string }[]): SettingOption[] =>
  items.map(({ key, label }) => ({ value: key, label }))

/** What each setting can be set to. "None" is left to the form, which has the words for it. */
export function settingOptions(source: CalendarSource, { from }: Pick<DateMapping, 'from'>) {
  const dates = optionsOf(source.props)
  return {
    from: dates,
    to: dates.filter((option) => option.value !== from),
    view: optionsOf(source.query?.views ?? []),
    colourBy: optionsOf(source.selects),
    done: optionsOf(source.checkboxes),
    location: optionsOf(source.texts),
  }
}

/** Anytype reads a query's first view until another is picked. A type has none. */
export function viewOf({ query }: CalendarSource, picked: string | null) {
  return query?.views.find(({ key }) => key === picked) ?? query?.views[0]
}

/** Falls back to the key for a property the type no longer has. */
export function dateLabel(type: CalendarSource, key: string): string {
  return type.props.find((prop) => prop.key === key)?.label ?? key
}

/** Falls back to the key for a property the type no longer has. */
export function panelLabel(type: CalendarSource, key: string): string {
  return type.panelProps.find((prop) => prop.key === key)?.label ?? key
}

/** Its colour-by option's hue, else its type's; neutral for a type no longer read. */
export function eventHue(event: CalendarEvent, type: CalendarSource | undefined): CategoryHue {
  return event.category ?? type?.category ?? 'graphite'
}
