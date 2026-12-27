import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { IconButton } from './IconButton'

describe('IconButton', () => {
  it('is not announced as a toggle when it is not one', () => {
    renderWithI18n(<IconButton icon="settings" label="Settings" />)
    expect(screen.getByRole('button', { name: 'Settings' })).not.toHaveAttribute('aria-pressed')
  })

  it.each([true, false])('reports whether a toggle is pressed: %s', (active) => {
    renderWithI18n(<IconButton icon="settings" label="Settings" active={active} />)
    expect(screen.getByRole('button', { name: 'Settings', pressed: active })).toBeInTheDocument()
  })
})
