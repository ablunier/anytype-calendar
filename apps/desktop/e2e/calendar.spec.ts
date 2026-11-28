import { copy, expect, signInWithSchemaPicked, test } from './app'

// The fake gateway seeds the month the app starts in, and its neighbours, from the real clock. A
// check reads only titles seeded on days every month has, and never depends on which day today is.
// These are copied from the Meeting seeds in in-memory-events-gateway.ts.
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
  // The native radio is visually hidden under its label, so Space selects it.
  const view = async (name: string): Promise<void> => {
    const radio = window.getByRole('radio', { name, exact: true })
    await radio.focus()
    await radio.press('Space')
    await expect(radio).toBeChecked()
  }
  // The sidebar's mini month has arrows of the same names.
  const navigator = window.getByRole('toolbar', { name: copy.calendar.nav.label })
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeVisible()
  const thisMonth = (await heading.textContent()) ?? ''

  await navigator.getByRole('button', { name: copy.calendar.nav.next.month }).click()
  await expect(heading).not.toHaveText(thisMonth)
  await navigator.getByRole('button', { name: copy.calendar.nav.prev.month }).click()
  await expect(heading).toHaveText(thisMonth)

  await view(copy.calendar.view.week)
  await expect(window.getByRole('table', { name: copy.calendar.grid.week })).toBeVisible()
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeHidden()
  const thisWeek = (await heading.textContent()) ?? ''

  await navigator.getByRole('button', { name: copy.calendar.nav.next.week }).click()
  await expect(heading).not.toHaveText(thisWeek)
  await navigator.getByRole('button', { name: copy.calendar.nav.prev.week }).click()
  await expect(heading).toHaveText(thisWeek)

  await view(copy.calendar.view.month)
  await expect(window.getByRole('grid', { name: copy.calendar.grid.month })).toBeVisible()
})
