import { copy, expect, signInWithSchemaPicked, TASK, test } from './app'

test('an event created on the grid can be rescheduled and marked done', async ({ launch }) => {
  const { window } = await launch()
  await signInWithSchemaPicked(window, TASK)

  // The fake account is seeded around the month of the real today, and its days stay within 28.
  const now = new Date()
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

  // The day number is clear of any object drawn in the cell.
  const dayNumber = cell(created).locator('time')
  // Selecting a day opens the detail panel and narrows the grid; double-clicking only after
  // that keeps both presses on the same cell.
  await dayNumber.click()
  await expect(window.getByRole('complementary', { name: copy.calendar.detailPanel.dayDetailLabel })).toBeVisible()
  await dayNumber.dblclick()
  await window.getByRole('textbox', { name: copy.calendar.create.name }).fill(title)
  await window.getByRole('combobox', { name: copy.calendar.create.type }).selectOption({ label: 'Task' })
  await window.getByRole('button', { name: copy.calendar.create.submit, exact: true }).click()
  await expect(chipOn(created)).toBeVisible()

  await chipOn(created).click()
  await window.getByRole('button', { name: /^Due date: / }).click()
  const picker = window.getByRole('dialog', { name: 'Due date' })
  await picker.getByRole('button', { name: longDate(rescheduled), exact: true }).click()
  await expect(chipOn(rescheduled)).toBeVisible()
  await expect(chipOn(created)).toBeHidden()

  await window.getByRole('switch', { name: copy.calendar.eventDetail.done }).click()
  await expect(window.getByRole('switch', { name: copy.calendar.eventDetail.done })).toBeChecked()
  await expect(chipOn(rescheduled)).toHaveClass(/opacity-55/)
})
