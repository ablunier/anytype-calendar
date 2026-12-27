import type { Locator } from '@playwright/test'
import { copy, expect, signInWithSchemaPicked, TASK, test } from './app'

/** Two lanes over the four the band draws collapsed; seeded tasks can only add to them. */
const CREATED = 6

/** How far the scroller around `inside` is scrolled. */
const scrolled = (inside: Locator): Promise<number> =>
  inside.evaluate((element) => Math.round(element.closest('.overflow-auto')?.scrollTop ?? Number.NaN))

const topOf = async (locator: Locator): Promise<number> => (await locator.boundingBox())?.y ?? Number.NaN

test('a crowded all-day band expands into the scroll and collapses back to the hour in view', async ({ launch }) => {
  // Read before launch: the week view opens on the app's own today.
  const now = new Date()
  const { window } = await launch()
  await signInWithSchemaPicked(window, TASK)

  const chips = window.getByRole('button', { name: /^Band event / })
  for (let index = 1; index <= CREATED; index++) {
    // The day number is clear of any object drawn in the cell.
    await window.locator(`td[data-day="${now.getDate()}"] time`).dblclick()
    await window.getByRole('textbox', { name: copy.calendar.create.name }).fill(`Band event ${index}`)
    await window.getByRole('combobox', { name: copy.calendar.create.type }).selectOption({ label: TASK.name })
    await window.getByRole('button', { name: copy.calendar.create.submit, exact: true }).click()
    await expect(window.getByRole('dialog')).toBeHidden()
  }
  const closePanel = window.getByRole('button', { name: copy.calendar.detailPanel.close, exact: true })
  if (await closePanel.isVisible()) await closePanel.click()

  // The native radio is visually hidden under its label, so Space selects it.
  await window.getByRole('radio', { name: copy.calendar.view.week, exact: true }).press('Space')
  const table = window.getByRole('table', { name: copy.calendar.grid.week })
  await expect(table).toBeVisible()

  const today = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const more = window.getByRole('button', { name: new RegExp(`^\\+\\d+ more on ${today}$`) })
  const showLess = window.getByRole('button', { name: copy.calendar.allDayBand.showLess, exact: true })
  // By its text, since the mini month marks today too.
  const header = window.locator('button[aria-current="date"]', { hasText: /^[A-Z][a-z]{2}\d+$/ })
  const scrollTo = async (top: number): Promise<void> => {
    await window.mouse.wheel(0, -10_000)
    await expect.poll(() => scrolled(table)).toBe(0)
    await window.mouse.wheel(0, top)
    await expect.poll(() => scrolled(table)).toBe(top)
  }
  const overHours = async (): Promise<void> => {
    const body = await window.locator('body').boundingBox()
    if (!body) throw new Error('The window has no size')
    await window.mouse.move(body.width / 2, body.height - 40)
  }
  await overHours()

  await expect(more).toBeVisible()
  await scrollTo(200)
  const headerTop = await topOf(header)
  const hourTop = await topOf(table)

  // The second press lands where a bar has just been drawn, and must not open it.
  await more.dblclick()
  await expect(chips).toHaveCount(CREATED)
  await expect(showLess).toBeFocused()
  await expect(more).toBeHidden()
  await expect(closePanel).toBeHidden()
  await expect(window.getByRole('dialog')).toBeHidden()

  await overHours()
  const bandTop = await topOf(showLess)
  await scrollTo(150)
  expect(await topOf(header)).toBeCloseTo(headerTop, 0)
  expect(await topOf(showLess)).toBeCloseTo(bandTop - 150, 0)

  await showLess.click()
  await expect(more).toBeVisible()
  await expect.poll(() => topOf(table)).toBeCloseTo(hourTop, 0)
  expect(await topOf(header)).toBeCloseTo(headerTop, 0)
})
