import { renderWithI18n } from '@renderer/test/render'
import type { CalendarEvent } from '@renderer/types'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DayDetail } from './DayDetail'

/** A timed range from the 20th at 22:00 to the 22nd at 09:00, as the day panel lists it. */
const range: CalendarEvent = {
  id: 'obj-range',
  title: 'Offsite',
  type: 'meeting',
  space: 'work',
  rank: 0,
  date: '2026-10-20',
  time: '22:00',
  end: '09:00',
  until: '2026-10-22',
  allDay: false,
  details: [],
}

const singleDay: CalendarEvent = {
  ...range,
  id: 'obj-single',
  title: 'Standup',
  time: '10:00',
  end: '11:00',
  until: undefined,
}

function timeOf(date: string, event: CalendarEvent): string {
  renderWithI18n(<DayDetail date={date} events={[event]} typesByKey={new Map()} onOpenEvent={() => {}} />)
  const row = screen.getByRole('button', { name: new RegExp(event.title) })
  return row.textContent ?? ''
}

describe('DayDetail time column', () => {
  it('shows when a timed range ends on its last day, as the agenda does', () => {
    expect(timeOf('2026-10-22', range)).toContain('Until 09:00')
  })

  it('shows the start and end of a single-day event', () => {
    expect(timeOf('2026-10-20', singleDay)).toContain('10:00 – 11:00')
  })
})

describe('DayDetail row order', () => {
  /** An all-day object on the last day of `range`, which the agenda lists above it. */
  const holiday: CalendarEvent = {
    id: 'obj-holiday',
    title: 'Holiday',
    type: 'task',
    space: 'work',
    rank: 0,
    date: '2026-10-22',
    allDay: true,
    details: [],
  }

  it('lists a day as the agenda does, all-day rows first', () => {
    renderWithI18n(
      <DayDetail date="2026-10-22" events={[range, holiday]} typesByKey={new Map()} onOpenEvent={() => {}} />,
    )
    const rows = screen.getAllByRole('button').map((row) => row.textContent ?? '')
    expect(rows[0]).toContain('Holiday')
    expect(rows[1]).toContain('Offsite')
  })

  it('breaks a tie by name, whichever order the events arrive in', () => {
    const zeta: CalendarEvent = { ...singleDay, id: 'obj-zeta', title: 'Zeta review', time: '09:00', end: '10:00' }
    const alpha: CalendarEvent = { ...singleDay, id: 'obj-alpha', title: 'Alpha review', time: '09:00', end: '10:00' }
    renderWithI18n(<DayDetail date="2026-10-20" events={[zeta, alpha]} typesByKey={new Map()} onOpenEvent={() => {}} />)
    const rows = screen.getAllByRole('button').map((row) => row.textContent ?? '')
    expect(rows[0]).toContain('Alpha review')
    expect(rows[1]).toContain('Zeta review')
  })
})
