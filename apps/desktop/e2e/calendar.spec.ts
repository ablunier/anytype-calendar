import { copy, expect, signInWithSchemaPicked, test } from './app'

// The fake gateway seeds the month the app starts in, on days 2 to 28 of it, so a check
// never reads a day that month might not have, and never depends on which day today is.
const SEEDED_MEETINGS = ['Weekly planning', 'Standup', 'Design review', 'Sync with Mara', 'Interview: Sofia']

test('picking the schema shows the sample events on the month grid', async ({ launch }) => {
  const { window } = await launch()
  await signInWithSchemaPicked(window)

  const month = window.getByRole('grid', { name: copy.calendar.grid.month })
  for (const title of SEEDED_MEETINGS) {
    await expect(month.getByRole('button', { name: title }).first()).toBeVisible()
  }
})

test('the view can be switched and the period moved', async ({ launch }) => {
  const { window } = await launch()
  await signInWithSchemaPicked(window)
  const heading = window.getByRole('heading', { level: 1 })
  // The native radio is visually hidden, so its label is clicked.
  const view = (name: string) =>
    window.getByRole('radiogroup', { name: copy.calendar.nav.view }).locator('label', { hasText: name })
  // The sidebar's mini month has arrows of the same names.
  const navigator = heading.locator('xpath=..')
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeVisible()
  const thisMonth = (await heading.textContent()) ?? ''

  await navigator.getByRole('button', { name: copy.calendar.nav.next.month }).click()
  await expect(heading).not.toHaveText(thisMonth)
  await navigator.getByRole('button', { name: copy.calendar.nav.prev.month }).click()
  await expect(heading).toHaveText(thisMonth)

  await view(copy.calendar.view.week).click()
  await expect(window.getByRole('table', { name: copy.calendar.grid.week })).toBeVisible()
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeHidden()
  const thisWeek = (await heading.textContent()) ?? ''

  await navigator.getByRole('button', { name: copy.calendar.nav.next.week }).click()
  await expect(heading).not.toHaveText(thisWeek)
  await navigator.getByRole('button', { name: copy.calendar.nav.prev.week }).click()
  await expect(heading).toHaveText(thisWeek)

  await view(copy.calendar.view.month).click()
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeVisible()
})
