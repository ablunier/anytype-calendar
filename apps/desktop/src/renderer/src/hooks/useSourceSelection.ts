import { indexBy, mappingIn, offeredMapping } from '@renderer/lib/calendar'
import type { CalendarSelection, CalendarSource, DateMapping, SourceChange } from '@renderer/types'
import { useMemo, useState } from 'react'

export interface SourceSelection {
  spaceKeys: string[]
  typeKeys: string[]
  /** Types that are both selected and inside a selected space. */
  activeTypes: CalendarSource[]
  /** The Selection as it stands, e.g. to save it. The same object until it changes. */
  selected: CalendarSelection
  mappingFor: (type: CalendarSource) => DateMapping
  toggleSpace: (key: string) => void
  toggleType: (key: string) => void
  changeSource: (key: string, change: SourceChange) => void
}

const toggle = (keys: string[], key: string): string[] =>
  keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]

/**
 * Interaction state, not data — the types themselves arrive as an argument, so the screens
 * using this hook still take everything they render through props. `initial` is read once,
 * on mount. A type with no entry in `dates` uses its own `from`/`to`, which also covers
 * types that arrive after mount.
 */
export function useSourceSelection(types: CalendarSource[], initial: CalendarSelection): SourceSelection {
  const [selected, setSelected] = useState(() => withOfferedDates(initial, types))
  const { spaceKeys, typeKeys, dates } = selected

  /* A re-read can take away a date a type's entry names. The entry is dropped, not just
   * hidden, so the type is drawn — and saved — with its own dates from then on, and the date
   * coming back later does not revive a choice that is no longer the saved one. A property the
   * entry colours by is forgotten the same way, keeping its dates. Adjusted during render, as
   * App does, so no frame draws the stale entry. */
  const [typesSeen, setTypesSeen] = useState(types)
  if (types !== typesSeen) {
    setTypesSeen(types)
    setSelected((current) => withOfferedDates(current, types))
  }

  const activeTypes = useMemo(
    () => types.filter((type) => spaceKeys.includes(type.space) && typeKeys.includes(type.key)),
    [types, spaceKeys, typeKeys],
  )

  const changeSource = (key: string, change: SourceChange): void => {
    const type = types.find((candidate) => candidate.key === key)
    if (!type) return
    setSelected((current) => {
      const mapping = { ...mappingIn(current.dates, type), ...change }
      // A range from a date to itself is not a selection main accepts, so it becomes one date.
      if (mapping.to === mapping.from) mapping.to = null
      return { ...current, dates: { ...current.dates, [key]: mapping } }
    })
  }

  return {
    spaceKeys,
    typeKeys,
    activeTypes,
    selected,
    mappingFor: (type) => mappingIn(dates, type),
    toggleSpace: (key) => setSelected((current) => ({ ...current, spaceKeys: toggle(current.spaceKeys, key) })),
    toggleType: (key) => setSelected((current) => ({ ...current, typeKeys: toggle(current.typeKeys, key) })),
    changeSource,
  }
}

/**
 * The same object when nothing changes, so an unchanged read is not a change. Entries of types
 * missing from `types` are kept, for when the type comes back.
 */
function withOfferedDates(selected: CalendarSelection, types: CalendarSource[]): CalendarSelection {
  const byKey = indexBy(types)
  let changed = false
  const offered = Object.entries(selected.dates).flatMap(([key, mapping]): [string, DateMapping][] => {
    const type = byKey.get(key)
    const kept = type === undefined ? mapping : offeredMapping(type, mapping)
    if (kept !== mapping) changed = true
    return kept === null ? [] : [[key, kept]]
  })
  return changed ? { ...selected, dates: Object.fromEntries(offered) } : selected
}
