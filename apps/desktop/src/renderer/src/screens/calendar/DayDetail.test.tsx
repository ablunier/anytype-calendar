import { renderWithI18n } from '@renderer/test/render'
import type { CalendarEvent } from '@renderer/types'
import { cleanup, screen } from '@testing-library/react'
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

const allDay: CalendarEvent = {
  id: 'obj-all-day',
  title: 'Holiday',
  type: 'task',
  space: 'work',
  rank: 0,
  date: '2026-10-20',
  until: '2026-10-22',
  allDay: true,
  details: [],
}

function timeOf(date: string, event: CalendarEvent = range): string {
  cleanup()
  renderWithI18n(<DayDetail date={date} events={[event]} typesByKey={new Map()} onOpenEvent={() => {}} />)
  const row = screen.getByRole('button', { name: /Offsite|Holiday/ })
  return row.textContent ?? ''
}

describe('DayDetail time column', () => {
  it('shows the start on the first day', () => {
    expect(timeOf('2026-10-20')).toContain('22:00')
  })

  it('says all-day in the middle of a timed range', () => {
    const text = timeOf('2026-10-21')
    expect(text).toContain('all-day')
    expect(text).not.toContain('22:00')
  })

  it('shows when it ends on the last day, as the agenda does', () => {
    expect(timeOf('2026-10-22')).toContain('09:00')
  })

  it('keeps an all-day range all-day on every day', () => {
    for (const date of ['2026-10-20', '2026-10-21', '2026-10-22']) {
      expect(timeOf(date, allDay)).toContain('all-day')
    }
  })
})
