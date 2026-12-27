import { renderWithI18n } from '@renderer/test/render'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AuthApiKey } from './AuthApiKey'

function renderAuthApiKey() {
  const onConnect = vi.fn()
  const view = renderWithI18n(<AuthApiKey onCancel={() => {}} onConnect={onConnect} />)
  const field = screen.getByRole('textbox', { name: 'API key' })
  return { ...view, onConnect, field }
}

describe('AuthApiKey', () => {
  it('opens with focus in its field', () => {
    const { field } = renderAuthApiKey()
    expect(field).toHaveFocus()
  })

  it('submits the key, trimmed, on Enter', async () => {
    const { user, onConnect } = renderAuthApiKey()
    await user.keyboard('  ak_123 {Enter}')
    expect(onConnect).toHaveBeenCalledExactlyOnceWith('ak_123')
  })

  it('does nothing on Enter while the key is empty', async () => {
    const { user, field, onConnect } = renderAuthApiKey()
    await user.type(field, '   {Enter}')
    expect(onConnect).not.toHaveBeenCalled()
  })

  it('submits the key by its button', async () => {
    const { user, onConnect } = renderAuthApiKey()
    await user.keyboard('ak_123')
    await user.click(screen.getByRole('button', { name: 'Connect' }))
    expect(onConnect).toHaveBeenCalledExactlyOnceWith('ak_123')
  })
})
