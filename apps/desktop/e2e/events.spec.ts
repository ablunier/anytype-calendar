import { copy, createTask, expect, signInWithSchemaPicked, TASK, test } from './app'

test('an event created on the grid can be rescheduled and marked done', async ({ launch }) => {
  // Read before launch: the grid opens on the app's own today, which a run past midnight would leave behind.
  // The fake account is seeded around that month, and its days stay within 28.
  const now = new Date()
  const { window } = await launch()
  await signInWithSchemaPicked(window, TASK)

  const created = Math.min(now.getDate(), 27)
  const rescheduled = created + 1
  const title = 'End-to-end event'
  const longDate = (day: number) =>
    new Date(now.getFullYear(), now.getMonth(), day).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  const cell = (day: number) => window.locator(`td[data-day="${day}"]`)
  const chipOn = (day: number) => cell(day).getByRole('button', { name: new RegExp(title) })

  await createTask(window, created, title)
  await expect(chipOn(created)).toBeVisible()

  await chipOn(created).click()
  await window.getByRole('button', { name: /^Due date: / }).click()
  const picker = window.getByRole('dialog', { name: 'Due date' })
  await picker.getByRole('button', { name: longDate(rescheduled), exact: true }).click()
  await expect(chipOn(rescheduled)).toBeVisible()
  await expect(chipOn(created)).toBeHidden()

  await window.getByRole('switch', { name: copy.calendar.eventDetail.done }).click()
  await expect(window.getByRole('switch', { name: copy.calendar.eventDetail.done })).toBeChecked()
  await expect(chipOn(rescheduled).getByText(title)).toHaveCSS('text-decoration-line', 'line-through')
})
