import type { CalendarSelection, CalendarSource, DateMapping } from '@renderer/types'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useSourceSelection } from './useSourceSelection'

const TASK: CalendarSource = {
  key: 'sp_1:task',
  space: 'sp_1',
  label: 'Task',
  category: 'denim',
  icon: 'calendar',
  props: [
    { key: 'due_date', label: 'Due date' },
    { key: 'start_date', label: 'Start date' },
    { key: 'end_date', label: 'End date' },
  ],
  selects: [],
  checkboxes: [],
  texts: [],
  panelProps: [],
  from: 'due_date',
  to: null,
  includesTime: false,
  colourBy: null,
  panel: [],
  done: null,
  location: null,
}

const NOTE: CalendarSource = { ...TASK, key: 'sp_1:note', label: 'Note' }
const MEETING: CalendarSource = { ...TASK, key: 'sp_2:meeting', space: 'sp_2', label: 'Meeting' }

const RANGE: DateMapping = {
  from: 'start_date',
  to: 'end_date',
  includesTime: false,
  colourBy: null,
  panel: [],
  done: null,
  location: null,
  view: null,
}

const NOTHING_PICKED: CalendarSelection = { spaceKeys: [], typeKeys: [], dates: {} }

function renderSelection(types: CalendarSource[], initial: CalendarSelection = NOTHING_PICKED) {
  return renderHook(({ types }) => useSourceSelection(types, initial), { initialProps: { types } })
}

describe('useSourceSelection', () => {
  it('adds a space or a type on toggle, and removes it on the next', () => {
    const { result } = renderSelection([TASK])
    act(() => result.current.toggleSpace('sp_1'))
    act(() => result.current.toggleType('sp_1:task'))
    expect(result.current.spaceKeys).toEqual(['sp_1'])
    expect(result.current.typeKeys).toEqual(['sp_1:task'])
    act(() => result.current.toggleSpace('sp_1'))
    act(() => result.current.toggleType('sp_1:task'))
    expect(result.current.spaceKeys).toEqual([])
    expect(result.current.typeKeys).toEqual([])
  })

  it('clears To when From is set to the date To names', () => {
    const { result } = renderSelection([TASK], { ...NOTHING_PICKED, dates: { 'sp_1:task': RANGE } })
    act(() => result.current.changeSource('sp_1:task', { from: 'end_date' }))
    expect(result.current.mappingFor(TASK)).toMatchObject({ from: 'end_date', to: null })
  })

  it('keeps To when From is set to another date', () => {
    const { result } = renderSelection([TASK], { ...NOTHING_PICKED, dates: { 'sp_1:task': RANGE } })
    act(() => result.current.changeSource('sp_1:task', { from: 'due_date' }))
    expect(result.current.mappingFor(TASK)).toMatchObject({ from: 'due_date', to: 'end_date' })
  })

  it('changes only what it is given, on top of the earlier changes', () => {
    const { result } = renderSelection([TASK])
    act(() => result.current.changeSource('sp_1:task', { includesTime: true }))
    act(() => result.current.changeSource('sp_1:task', { to: 'end_date' }))
    expect(result.current.mappingFor(TASK)).toEqual({ ...RANGE, from: 'due_date', includesTime: true })
  })

  it('counts as active only the selected types inside a selected space', () => {
    const { result } = renderSelection([TASK, NOTE, MEETING], {
      ...NOTHING_PICKED,
      spaceKeys: ['sp_1'],
      typeKeys: ['sp_1:task', 'sp_2:meeting'],
    })
    expect(result.current.activeTypes).toEqual([TASK])
  })

  it('drops an entry whose date a re-read takes away, so the type falls back to its own dates', () => {
    const { result, rerender } = renderSelection([TASK], { ...NOTHING_PICKED, dates: { 'sp_1:task': RANGE } })
    const withoutEnd: CalendarSource = { ...TASK, props: TASK.props.filter((prop) => prop.key !== 'end_date') }
    rerender({ types: [withoutEnd] })
    expect(result.current.selected.dates).toEqual({})
    expect(result.current.mappingFor(withoutEnd)).toMatchObject({ from: 'due_date', to: null })
  })

  it('keeps the entry of a type the re-read no longer has', () => {
    const { result, rerender } = renderSelection([TASK, NOTE], {
      ...NOTHING_PICKED,
      dates: { 'sp_1:task': RANGE, 'sp_1:note': RANGE },
    })
    const withoutEnd: CalendarSource = { ...TASK, props: TASK.props.filter((prop) => prop.key !== 'end_date') }
    rerender({ types: [withoutEnd] })
    expect(result.current.selected.dates).toEqual({ 'sp_1:note': RANGE })
  })

  it('leaves the Selection the same object when a re-read changes nothing', () => {
    const { result, rerender } = renderSelection([TASK, NOTE], { ...NOTHING_PICKED, dates: { 'sp_1:task': RANGE } })
    const before = result.current.selected
    rerender({ types: [{ ...TASK }, { ...NOTE }] })
    expect(result.current.selected).toBe(before)
  })
})
