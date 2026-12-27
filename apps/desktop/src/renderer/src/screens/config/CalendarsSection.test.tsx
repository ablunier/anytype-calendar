import { FEEDS_COLOURS, nextFeedsColour } from '@anytype-calendar/feeds/domain'
import en from '@renderer/i18n/locales/en.json'
import { hueOf } from '@renderer/lib/schema'
import { renderWithI18n } from '@renderer/test/render'
import type { CalendarSubscription } from '@renderer/types'
// biome-ignore lint/plugin/user-event-not-fire-event: user-event cannot drive native drag and drop.
import { act, fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CalendarsSection } from './CalendarsSection'

function renderSection() {
  const onAdd = vi.fn().mockResolvedValue({ ok: true })
  const view = renderWithI18n(
    <CalendarsSection
      feeds={[]}
      onAdd={onAdd}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
      onReorder={vi.fn()}
      onRefresh={vi.fn()}
    />,
  )
  const swatches = within(screen.getByRole('group', { name: 'Colour' }))
  return { ...view, onAdd, swatches }
}

describe('CalendarsSection colour swatches', () => {
  it('are radios with the next free colour checked', () => {
    const { swatches } = renderSection()
    const radios = swatches.getAllByRole('radio')
    expect(radios).toHaveLength(FEEDS_COLOURS.length)
    expect(radios.filter((radio) => (radio as HTMLInputElement).checked)).toEqual([
      swatches.getByRole('radio', { name: en.feeds.colours[nextFeedsColour([])] }),
    ])
  })

  it('are one tab stop, and the arrow keys move between them', async () => {
    const { user, swatches } = renderSection()
    await user.type(screen.getByRole('textbox', { name: 'iCal address' }), 'https://example.com/a.ics')
    await user.click(screen.getByRole('textbox', { name: 'Name (optional)' }))
    await user.tab()
    const first = nextFeedsColour([])
    expect(swatches.getByRole('radio', { name: en.feeds.colours[first] })).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    const next = FEEDS_COLOURS[(FEEDS_COLOURS.indexOf(first) + 1) % FEEDS_COLOURS.length]
    expect(swatches.getByRole('radio', { name: en.feeds.colours[next] })).toBeChecked()
    expect(swatches.getByRole('radio', { name: en.feeds.colours[next] })).toHaveFocus()

    await user.tab()
    expect(screen.getByRole('button', { name: 'Add calendar' })).toHaveFocus()
  })

  it('do not submit the form on Enter', async () => {
    const { user, onAdd, swatches } = renderSection()
    await user.type(screen.getByRole('textbox', { name: 'iCal address' }), 'https://example.com/a.ics')
    await user.click(swatches.getByRole('radio', { name: en.feeds.colours.teal }))
    await user.keyboard('{Enter}')
    expect(onAdd).not.toHaveBeenCalled()
    expect(swatches.getByRole('radio', { name: en.feeds.colours.teal })).toBeChecked()
  })

  it('leave Enter in the address field submitting the form', async () => {
    const { user, onAdd, swatches } = renderSection()
    await user.click(swatches.getByRole('radio', { name: en.feeds.colours.teal }))
    await user.type(screen.getByRole('textbox', { name: 'iCal address' }), 'https://example.com/a.ics{Enter}')
    expect(onAdd).toHaveBeenCalledWith('https://example.com/a.ics', '', 'teal')
  })
})

function subscription(id: string): CalendarSubscription {
  const host = 'example.com'
  return { key: `feed:${id}`, id, name: id, category: hueOf('blue'), colour: 'blue', host, status: { state: 'synced' } }
}

const moveDownName = (id: string) => en.feeds.moveDown.replace('{{name}}', id)

/** `onReorder` stays unsaved until the test settles it; `push` is main sending the list. */
function renderList(...ids: string[]) {
  const saves: { resolve: () => void; reject: (error: Error) => void }[] = []
  const onReorder = vi.fn((_ids: string[]) => {
    return new Promise<void>((resolve, reject) => {
      saves.push({ resolve, reject })
    })
  })
  const section = (list: string[]) => (
    <CalendarsSection
      feeds={list.map(subscription)}
      onAdd={vi.fn()}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
      onReorder={onReorder}
      onRefresh={vi.fn()}
    />
  )
  const view = renderWithI18n(section(ids))
  const list = ['a', 'b', 'c', 'd']
  const rows = () => within(screen.getByRole('list', { name: en.feeds.listLabel })).getAllByRole('listitem')
  return {
    ...view,
    onReorder,
    push: (...list: string[]) => view.rerender(section(list)),
    save: (index: number) => act(async () => saves[index]?.resolve()),
    fail: (index: number) => act(async () => saves[index]?.reject(new Error('disk full'))),
    shown: () => rows().map((row) => list.find((id) => within(row).queryByRole('button', { name: moveDownName(id) }))),
    row: (id: string) => rows().find((row) => within(row).queryByText(id)) as HTMLElement,
    moveDown: (id: string) => view.user.click(screen.getByRole('button', { name: moveDownName(id) })),
  }
}

describe('CalendarsSection order', () => {
  it('counts two moves made before the first is saved', async () => {
    const { onReorder, moveDown, shown } = renderList('a', 'b', 'c')
    await moveDown('a')
    await moveDown('a')
    expect(onReorder).toHaveBeenLastCalledWith(['b', 'c', 'a'])
    expect(shown()).toEqual(['b', 'c', 'a'])
  })
  it('shows a subscription added or removed while the order is saved', async () => {
    const { moveDown, push, shown } = renderList('a', 'b', 'c')
    await moveDown('a')
    push('a', 'c', 'd')
    expect(shown()).toEqual(['a', 'c', 'd'])
  })
  it('keeps a dropped row where it was dropped until the order is saved', async () => {
    const { onReorder, row, push, save, shown } = renderList('a', 'b', 'c')
    const dataTransfer = {}
    fireEvent.dragStart(row('a'), { dataTransfer })
    fireEvent.dragOver(row('c'), { dataTransfer })
    fireEvent.drop(row('c'), { dataTransfer })
    fireEvent.dragEnd(row('a'), { dataTransfer })
    expect(onReorder).toHaveBeenCalledExactlyOnceWith(['b', 'c', 'a'])
    expect(shown()).toEqual(['b', 'c', 'a'])

    push('b', 'c', 'a')
    await save(0)
    expect(shown()).toEqual(['b', 'c', 'a'])
  })

  it('stays on the last move while an earlier one is saved', async () => {
    const { moveDown, push, save, shown } = renderList('a', 'b', 'c')
    await moveDown('a')
    await moveDown('a')
    push('b', 'a', 'c')
    await save(0)
    expect(shown()).toEqual(['b', 'c', 'a'])
  })

  it('goes back to the saved order and says so when a save fails', async () => {
    const { moveDown, fail, shown } = renderList('a', 'b', 'c')
    await moveDown('a')
    await fail(0)
    expect(shown()).toEqual(['a', 'b', 'c'])
    expect(screen.getByText(en.feeds.changeFailed)).toBeVisible()
  })

  it('goes back to the last saved order when the second of two moves fails', async () => {
    const { moveDown, push, save, fail, shown } = renderList('a', 'b', 'c')
    await moveDown('a')
    await moveDown('a')
    push('b', 'a', 'c')
    await save(0)
    await fail(1)
    expect(shown()).toEqual(['b', 'a', 'c'])
    expect(screen.getByText(en.feeds.changeFailed)).toBeVisible()
  })

  it('follows main again once the order is saved', async () => {
    const { moveDown, push, save, shown } = renderList('a', 'b', 'c')
    await moveDown('a')
    push('b', 'a', 'c')
    await save(0)
    push('c', 'b', 'a')
    expect(shown()).toEqual(['c', 'b', 'a'])
  })
})
