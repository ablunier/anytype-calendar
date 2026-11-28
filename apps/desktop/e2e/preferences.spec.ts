import { copy, expect, openSettings, signInWithApiKey, test } from './app'

test('a preference changed in Settings is kept on the next launch', async ({ launch }) => {
  const first = await launch()
  await signInWithApiKey(first.window)
  await openSettings(first.window)
  const weekNumbers = first.window.getByRole('checkbox', { name: copy.config.showWeekNumbers })
  await expect(weekNumbers).not.toBeChecked()
  // The native box is visually hidden under its label, so a pointer lands on the label instead.
  await weekNumbers.press('Space')
  // Main writes the file before it pushes the value back, so a checked box is a saved one.
  await expect(weekNumbers).toBeChecked()
  await first.quit()

  const second = await launch()
  await openSettings(second.window)
  await expect(second.window.getByRole('checkbox', { name: copy.config.showWeekNumbers })).toBeChecked()
})
