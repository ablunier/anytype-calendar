import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { agendaTimeText } from './agenda-text'

const t = (() => '') as unknown as TFunction

describe('agendaTimeText', () => {
  it('lets a 12-hour range wrap only around its dash', () => {
    const text = agendaTimeText(t, { kind: 'at', start: '10:30', end: '11:30' }, (hhmm) => `${hhmm} a. m.`)
    expect(text).toBe('10:30\u00a0a.\u00a0m. – 11:30\u00a0a.\u00a0m.')
  })
})
