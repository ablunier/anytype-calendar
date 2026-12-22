import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RenderErrorBoundary } from './RenderErrorBoundary'

function Broken(): React.JSX.Element {
  throw new Error('cannot draw')
}

describe('RenderErrorBoundary', () => {
  beforeEach(() => {
    // React logs a caught render error; the test expects one.
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('draws its children when nothing throws', () => {
    renderWithI18n(
      <RenderErrorBoundary onReload={() => {}}>
        <p>calendar</p>
      </RenderErrorBoundary>,
    )
    expect(screen.getByText('calendar')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull()
  })

  it('shows a recovery screen with a reload instead of a blank window when a child throws', async () => {
    const onReload = vi.fn()
    const { user } = renderWithI18n(
      <RenderErrorBoundary onReload={onReload}>
        <Broken />
      </RenderErrorBoundary>,
    )
    expect(screen.getByText('Something went wrong')).toBeTruthy()
    expect(console.error).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(onReload).toHaveBeenCalledOnce()
  })
})
