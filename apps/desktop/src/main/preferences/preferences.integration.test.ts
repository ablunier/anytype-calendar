import { IpcChannel } from '@shared/ipc'
import { describe, expect, test } from 'vitest'
import { setUpCalendarHarness } from '../test/calendar-harness'

const { launch } = setUpCalendarHarness()

type IpcChannelName = (typeof IpcChannel)[keyof typeof IpcChannel]

interface PreferenceCase {
  name: string
  get: IpcChannelName
  save: IpcChannelName
  changed: IpcChannelName
  initial: unknown
  saved: unknown
}

const PREFERENCES: PreferenceCase[] = [
  {
    name: 'theme',
    get: IpcChannel.themeGet,
    save: IpcChannel.themeSave,
    changed: IpcChannel.themeChanged,
    initial: null,
    saved: 'dark',
  },
  {
    name: 'language',
    get: IpcChannel.languageGet,
    save: IpcChannel.languageSave,
    changed: IpcChannel.languageChanged,
    initial: null,
    saved: 'gl',
  },
  {
    name: 'week numbers',
    get: IpcChannel.weekNumbersGet,
    save: IpcChannel.weekNumbersSave,
    changed: IpcChannel.weekNumbersChanged,
    initial: false,
    saved: true,
  },
  {
    name: 'calendar visibility',
    get: IpcChannel.calendarVisibilityGet,
    save: IpcChannel.calendarVisibilitySave,
    changed: IpcChannel.calendarVisibilityChanged,
    initial: { hidden: [], collapsed: false, collapsedSpaces: [] },
    saved: { hidden: ['type:a'], collapsed: true, collapsedSpaces: ['space-1'] },
  },
  {
    name: 'week start',
    get: IpcChannel.weekStartGet,
    save: IpcChannel.weekStartSave,
    changed: IpcChannel.weekStartChanged,
    initial: 0,
    saved: 6,
  },
  {
    name: 'time format',
    get: IpcChannel.timeFormatGet,
    save: IpcChannel.timeFormatSave,
    changed: IpcChannel.timeFormatChanged,
    initial: '24h',
    saved: '12h',
  },
  {
    name: 'calendar view',
    get: IpcChannel.calendarViewGet,
    save: IpcChannel.calendarViewSave,
    changed: IpcChannel.calendarViewChanged,
    initial: 'month',
    saved: 'agenda',
  },
  {
    name: 'agenda days',
    get: IpcChannel.agendaDaysGet,
    save: IpcChannel.agendaDaysSave,
    changed: IpcChannel.agendaDaysChanged,
    initial: 14,
    saved: 28,
  },
]

describe.each(PREFERENCES)('the $name preference', ({ get, save, changed, initial, saved }) => {
  test('starts at its default, with nothing broadcast', async () => {
    const calendar = await launch()

    expect(await calendar.invoke(get)).toEqual(initial)
    expect(calendar.broadcasts(changed)).toEqual([])
  })

  test('saved, it reads back and is broadcast', async () => {
    const calendar = await launch()

    await calendar.invoke(save, saved)

    expect(await calendar.invoke(get)).toEqual(saved)
    expect(calendar.broadcasts(changed)).toEqual([saved])
  })

  test('refuses what is not a value, and keeps the one it had', async () => {
    const calendar = await launch()

    await expect(calendar.invoke(save, 'not-a-value')).rejects.toThrow(TypeError)

    expect(await calendar.invoke(get)).toEqual(initial)
    expect(calendar.broadcasts(changed)).toEqual([])
  })

  test('survives a restart', async () => {
    const first = await launch()
    await first.invoke(save, saved)
    await first.settle()

    const second = await launch()

    expect(await second.invoke(get)).toEqual(saved)
  })
})

describe('the preferences together', () => {
  test('saving one leaves the others as they were', async () => {
    const first = await launch()
    await first.invoke(IpcChannel.themeSave, 'light')
    await first.invoke(IpcChannel.weekStartSave, 3)
    await first.settle()

    const second = await launch()

    expect(await second.invoke(IpcChannel.themeGet)).toBe('light')
    expect(await second.invoke(IpcChannel.weekStartGet)).toBe(3)
    expect(await second.invoke(IpcChannel.timeFormatGet)).toBe('24h')
  })

  test('the language can go back to the system default', async () => {
    const first = await launch()
    await first.invoke(IpcChannel.languageSave, 'es')
    await first.invoke(IpcChannel.languageSave, null)
    await first.settle()

    const second = await launch()

    expect(await second.invoke(IpcChannel.languageGet)).toBeNull()
  })
})
