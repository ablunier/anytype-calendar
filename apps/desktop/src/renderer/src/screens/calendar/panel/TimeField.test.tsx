import { Dialog } from '@renderer/components/ui'
import { TimeFormatContext } from '@renderer/screens/calendar/TimeFormatContext'
import { renderWithI18n } from '@renderer/test/render'
import type { TimeFormatSnapshot } from '@shared/ipc'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TimeField } from './TimeField'

function renderTimeField(format: TimeFormatSnapshot) {
  const onCommit = vi.fn()
  const onClose = vi.fn()
  const tree = (value: string) => (
    <TimeFormatContext.Provider value={format}>
      <Dialog open title="Edit" onClose={onClose}>
        <TimeField value={value} label="Start time" onCommit={onCommit} />
        <button type="button">Elsewhere</button>
      </Dialog>
    </TimeFormatContext.Provider>
  )
  const view = renderWithI18n(tree('09:30'))
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Start time' })
  const changeSavedTime = (value: string) => view.rerender(tree(value))
  // The dialog opens with focus in it; these start from a field the user has yet to click into.
  field.blur()
  return { ...view, onCommit, onClose, field, changeSavedTime }
}

describe.each([
  { format: '24h' as const, shown: '09:30', typed: '14:45', same: '9:30', changed: '11:00' },
  { format: '12h' as const, shown: '9:30 AM', typed: '2:45 pm', same: '09:30', changed: '11:00 AM' },
])('TimeField in the $format format', ({ format, shown, typed, same, changed }) => {
  it('shows the saved time', () => {
    const { field } = renderTimeField(format)
    expect(field).toHaveValue(shown)
  })

  it('commits a new time on blur', async () => {
    const { user, field, onCommit } = renderTimeField(format)
    await user.click(field)
    await user.clear(field)
    await user.type(field, typed)
    expect(onCommit).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('14:45')
  })

  it('commits a new time on Enter', async () => {
    const { user, field, onCommit } = renderTimeField(format)
    await user.click(field)
    await user.clear(field)
    await user.type(field, `${typed}{Enter}`)
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('14:45')
    expect(field).not.toHaveFocus()
  })

  it('does not commit the time it already has, however it is typed', async () => {
    const { user, field, onCommit } = renderTimeField(format)
    await user.click(field)
    await user.clear(field)
    await user.type(field, `${same}{Enter}`)
    expect(onCommit).not.toHaveBeenCalled()
    expect(field).toHaveValue(shown)
  })

  it('puts the saved time back on Escape without committing or closing the dialog around it', async () => {
    const { user, field, onCommit, onClose } = renderTimeField(format)
    await user.click(field)
    await user.clear(field)
    await user.type(field, `${typed}{Escape}`)
    expect(field).toHaveValue(shown)
    expect(field).not.toHaveFocus()
    expect(onCommit).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('puts the saved time back for what it cannot read', async () => {
    const { user, field, onCommit } = renderTimeField(format)
    await user.click(field)
    await user.clear(field)
    await user.type(field, 'soon{Enter}')
    expect(field).toHaveValue(shown)
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('writes nothing when left untouched after the saved time changed under it', async () => {
    const { user, field, onCommit, changeSavedTime } = renderTimeField(format)
    await user.click(field)
    changeSavedTime('11:00')
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('shows the new saved time while it has focus and is untouched', async () => {
    const { user, field, changeSavedTime } = renderTimeField(format)
    await user.click(field)
    changeSavedTime('11:00')
    expect(field).toHaveValue(changed)
  })

  it('replaces the new saved time with what is typed next', async () => {
    const { user, field, onCommit, changeSavedTime } = renderTimeField(format)
    await user.click(field)
    changeSavedTime('11:00')
    await user.keyboard(`${typed}{Enter}`)
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('14:45')
  })

  it.each<{ part: string; range: (colon: number) => [number, number]; keys: string; written: string }>([
    { part: 'the minutes selected', range: (colon) => [colon + 1, colon + 3], keys: '15', written: '11:15' },
    { part: 'the hour selected', range: (colon) => [0, colon], keys: '10', written: '10:00' },
    {
      part: 'the caret after the minutes',
      range: (colon) => [colon + 3, colon + 3],
      keys: '{Backspace}5',
      written: '11:05',
    },
  ])('keeps $part when the saved time changes under it', async ({ range, keys, written }) => {
    const { user, field, onCommit, changeSavedTime } = renderTimeField(format)
    await user.click(field)
    field.setSelectionRange(...range(field.value.indexOf(':')))
    changeSavedTime('11:00')
    await user.keyboard(`${keys}{Enter}`)
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(written)
  })
})
