import type { CalendarEvent, CalendarSource } from '@renderer/types'
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { drawnEvent } from './drawn-event-text'

const t = ((key: string) => (key === 'common.untitled' ? 'Untitled' : key)) as unknown as TFunction

const TASK: CalendarSource = {
  key: 'sp_1:task',
  space: 'sp_1',
  label: 'Task',
  icon: 'check',
  category: 'denim',
  from: 'start_date',
  to: 'end_date',
  includesTime: false,
  colourBy: null,
  panel: [],
  done: null,
  location: null,
  props: [],
  panelProps: [],
  selects: [],
  checkboxes: [],
  texts: [],
}

const EVENT: CalendarEvent = {
  id: 'ob_1',
  title: 'Standup',
  type: TASK.key,
  space: 'sp_1',
  rank: 0,
  date: '2026-11-11',
  allDay: true,
  details: [],
}

const FEED_EVENT: CalendarEvent = { ...EVENT, type: 'feed:f', space: 'feed:f', feed: { calendar: 'Holidays' } }

describe('drawnEvent', () => {
  it('names it by its title, or "Untitled" where it has none', () => {
    expect(drawnEvent(t, EVENT, TASK).name).toBe('Standup')
    expect(drawnEvent(t, { ...EVENT, title: '' }, TASK).name).toBe('Untitled')
  })

  it("takes the event's own hue, else its source's, else neutral", () => {
    expect(drawnEvent(t, { ...EVENT, category: 'clay' }, TASK).hue).toBe('clay')
    expect(drawnEvent(t, EVENT, TASK).hue).toBe('denim')
    expect(drawnEvent(t, EVENT, undefined).hue).toBe('graphite')
  })

  it("lets an Anytype object be moved, and not a feed's event", () => {
    expect(drawnEvent(t, EVENT, TASK).movable).toBe(true)
    expect(drawnEvent(t, FEED_EVENT, undefined).movable).toBe(false)
  })

  it('has an end to pull only where its source has a To apart from its From', () => {
    expect(drawnEvent(t, EVENT, TASK).resizable).toBe(true)
    expect(drawnEvent(t, EVENT, { ...TASK, to: null }).resizable).toBe(false)
    expect(drawnEvent(t, EVENT, { ...TASK, to: TASK.from }).resizable).toBe(false)
    expect(drawnEvent(t, FEED_EVENT, undefined).resizable).toBe(false)
  })

  it('tells apart the same object id in two spaces', () => {
    expect(drawnEvent(t, EVENT, TASK).key).not.toBe(drawnEvent(t, { ...EVENT, space: 'sp_2' }, TASK).key)
  })
})
