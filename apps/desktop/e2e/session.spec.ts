import { IN_MEMORY_AUTH_ACCEPTED_CODE } from '@anytype-calendar/auth/infrastructure'
import { copy, expect, openSettings, signInWithApiKey, test } from './app'

test('a session signed in by code is restored on the next launch', async ({ launch }) => {
  const first = await launch()
  await first.window.getByRole('button', { name: copy.auth.start.startConnection }).click()
  await first.window.getByRole('textbox', { name: copy.auth.code.srLabel }).fill(IN_MEMORY_AUTH_ACCEPTED_CODE)
  await first.window.getByRole('button', { name: copy.auth.code.verify }).click()
  await expect(first.window.getByRole('heading', { name: copy.auth.success.title })).toBeVisible()
  await first.quit()

  const second = await launch()
  // Nothing has been picked for the calendar yet, so a restored session opens on onboarding.
  await expect(second.window.getByRole('heading', { name: copy.onboarding.heading })).toBeVisible()
  await expect(second.window.getByRole('heading', { name: copy.auth.start.title })).toBeHidden()
})

test('a session signed in by API key can sign out', async ({ launch }) => {
  const { window } = await launch()
  await signInWithApiKey(window)
  await openSettings(window)
  await window.getByRole('button', { name: copy.config.session.signOut, exact: true }).click()
  await expect(window.getByRole('heading', { name: copy.auth.start.title })).toBeVisible()
})
