import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { IconButton } from './IconButton'

describe('IconButton', () => {
  it('is not announced as a toggle', () => {
    renderWithI18n(<IconButton icon="settings" label="Settings" />)
    expect(screen.getByRole('button', { name: 'Settings' })).not.toHaveAttribute('aria-pressed')
  })
})
