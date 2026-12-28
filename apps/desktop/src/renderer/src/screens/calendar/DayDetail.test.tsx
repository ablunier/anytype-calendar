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
  id: 'obj-single',
  title: 'Standup',
  type: 'meeting',
  space: 'work',
  rank: 0,
  date: '2026-10-20',
  time: '10:00',
  end: '11:00',
  allDay: false,
  details: [],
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
