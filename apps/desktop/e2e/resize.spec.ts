import type { Locator, Page } from '@playwright/test'
import { copy, expect, MEETING, signInWithSchemaPicked, test } from './app'

const TITLE = 'Resized meeting'

/* The fake account's seeded Meetings end on the 23rd, so a bar from the 24th has its week to itself. */
const FIRST = 24

const cell = (window: Page, day: number): Locator => window.locator(`td[data-day="${day}"]`)

/** The bar as it is read: the one a pulled edge is kept in is hidden from it. */
const bars = (window: Page): Locator =>
  window.getByRole('grid', { name: copy.calendar.grid.month }).getByRole('button', { name: new RegExp(TITLE) })

async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Nothing drawn to point at')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const detailPanelClose = (window: Page): Locator =>
  window.getByRole('button', { name: copy.calendar.detailPanel.close, exact: true })

/** Creates a Meeting on the day and leaves the panel it opens closed. */
async function create(window: Page, day: number, title: string): Promise<void> {
  await cell(window, day).locator('time').dblclick()
  await window.getByRole('textbox', { name: copy.calendar.create.name }).fill(title)
  await window.getByRole('button', { name: copy.calendar.create.submit, exact: true }).click()
  await expect(window.getByRole('dialog')).toBeHidden()
  const panel = detailPanelClose(window)
  if (await panel.isVisible()) await panel.click()
}

/** The days of the month the bar is drawn over, read from where its segments lie. */
async function drawnDays(window: Page): Promise<number[]> {
  const segments = await Promise.all((await bars(window).all()).map((bar) => bar.boundingBox()))
  const days: number[] = []
  for (let day = 1; day <= 28; day++) {
    const box = await cell(window, day).boundingBox()
    const covered = segments.some(
      (bar) =>
        bar &&
        box &&
        bar.x < box.x + box.width / 2 &&
        bar.x + bar.width > box.x + box.width / 2 &&
        bar.y > box.y &&
        bar.y < box.y + box.height,
    )
    if (covered) days.push(day)
  }
  return days
}

/** Takes hold of an edge and moves the pointer onto the day, without letting go. */
async function pull(window: Page, edge: 'start' | 'end', day: number): Promise<void> {
  const bar = edge === 'start' ? bars(window).first() : bars(window).last()
  await bar.hover()
  const from = await centre(bar.locator(`[data-edge="${edge}"]`))
  await window.mouse.move(from.x, from.y)
  await window.mouse.down()
  // At the bar's own lane in the day's week, so the pointer can be over the bar pulled.
  const target = await centre(cell(window, day))
  const top = (await cell(window, day).boundingBox())?.y ?? 0
  // Measured in the first segment's own week: the edge held may be in another than the day.
  const first = bars(window).first()
  const offset = (await centre(first)).y - ((await first.locator('xpath=ancestor::td').boundingBox())?.y ?? 0)
  await rest(window, target.x, top + offset)
}

/**
 * Moves there and then once more: a browser repeats `dragover` while the pointer rests, but
 * Playwright sends one only as it moves, and a drop needs one on whatever the preview put there.
 */
async function rest(window: Page, x: number, y: number): Promise<void> {
  await window.mouse.move(x, y, { steps: 8 })
  await window.mouse.move(x + 1, y, { steps: 2 })
}

test('a bar is pulled by its edges across the month grid', async ({ launch }) => {
  const { window } = await launch()
  await signInWithSchemaPicked(window, { ...MEETING, toDate: 'end_date' })

  const panel = detailPanelClose(window)
  await create(window, FIRST, TITLE)
  await expect.poll(() => drawnDays(window)).toEqual([24])

  await pull(window, 'end', 28)
  await expect.poll(() => drawnDays(window)).toEqual([24, 25, 26, 27, 28])
  // The bar it is pulled from is still there, and only the preview is to be seen.
  await expect(window.locator('td button[aria-hidden]')).toHaveCSS('opacity', '0')
  await window.mouse.up()
  await expect.poll(() => drawnDays(window)).toEqual([24, 25, 26, 27, 28])
  await expect(panel).toBeHidden()

  // Onto a day of its own bar.
  await pull(window, 'end', 25)
  await window.mouse.up()
  await expect.poll(() => drawnDays(window)).toEqual([24, 25])

  await pull(window, 'start', 25)
  await window.mouse.up()
  await expect.poll(() => drawnDays(window)).toEqual([25])

  // Escape after the preview has left the week the drag started in, then a new drag.
  await pull(window, 'end', 17)
  await expect.poll(() => drawnDays(window)).toEqual([25])
  await window.keyboard.press('Escape')
  await window.mouse.up()
  await pull(window, 'start', 17)
  await expect.poll(async () => (await drawnDays(window))[0]).toBe(17)
  await window.keyboard.press('Escape')
  await window.mouse.up()
  await expect.poll(() => drawnDays(window)).toEqual([25])
  await expect(panel).toBeHidden()

  await pull(window, 'end', 27)
  await window.mouse.up()
  await expect.poll(() => drawnDays(window)).toEqual([25, 26, 27])
})

test('a bar moved onto a later day of another bar lands on that day', async ({ launch }) => {
  const { window } = await launch()
  await signInWithSchemaPicked(window, { ...MEETING, toDate: 'end_date' })
  await create(window, FIRST, TITLE)
  await pull(window, 'end', 27)
  await window.mouse.up()
  await expect.poll(() => drawnDays(window)).toEqual([24, 25, 26, 27])

  await create(window, 28, 'Moved meeting')
  const moved = window.getByRole('button', { name: /Moved meeting/ })
  const over = bars(window).last()
  const box = await over.boundingBox()
  const target = await centre(cell(window, 27))
  if (!box) throw new Error('No bar to drop on')
  await moved.hover()
  await window.mouse.down()
  await rest(window, target.x, box.y + box.height / 2)
  await window.mouse.up()
  await expect(cell(window, 27).getByRole('button', { name: /Moved meeting/ })).toBeVisible()
})
