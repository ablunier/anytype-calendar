import { IN_MEMORY_FEEDS_SAMPLE_NAME, IN_MEMORY_FEEDS_SAMPLE_TITLES } from '@anytype-calendar/feeds/infrastructure'
import type { Page } from '@playwright/test'
import { copy, expect, openSettings, signInWithApiKey, test } from './app'

// The fake gateway answers any `.ics` address with one sample around the month the app starts in.
const ADDRESS = 'https://calendars.example/team.ics'
const { weekly, holiday, newYork } = IN_MEMORY_FEEDS_SAMPLE_TITLES

// Settings remounts when the account is first read, dropping what was typed, so wait for that read.
async function openSettingsOnceRead(window: Page): Promise<void> {
  await openSettings(window)
  await expect(window.getByText(copy.config.changesApply)).toBeVisible()
}

// A chip's name starts with its time, and 'Weekly team sync' must not match the moved week's
// 'Weekly team sync (moved)', which is a separate VEVENT and would hide a broken RRULE.
function endingWith(title: string): RegExp {
  return new RegExp(`${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
}

/** From Settings. An empty name takes the feed's own. */
async function subscribe(window: Page, address: string, name = ''): Promise<void> {
  await window.getByRole('textbox', { name: copy.feeds.url }).fill(address)
  await window.getByRole('textbox', { name: copy.feeds.nameOptional }).fill(name)
  await window.getByRole('button', { name: copy.feeds.add, exact: true }).click()
}

test('subscribing to an iCal address shows its events on the calendar', async ({ launch }) => {
  const { window } = await launch()
  await signInWithApiKey(window)
  await openSettingsOnceRead(window)

  await subscribe(window, ADDRESS)
  await expect(window.getByRole('list', { name: copy.feeds.listLabel })).toContainText(IN_MEMORY_FEEDS_SAMPLE_NAME)

  await window.getByRole('button', { name: copy.config.backToCalendar }).click()
  const month = window.getByRole('grid', { name: copy.calendar.grid.month })
  for (const title of [weekly, holiday, newYork]) {
    await expect(month.getByRole('button', { name: endingWith(title) }).first()).toBeVisible()
  }
})

test('subscribing to the same address again is refused, naming the subscription that has it', async ({ launch }) => {
  const { window } = await launch()
  await signInWithApiKey(window)
  await openSettingsOnceRead(window)
  // Not the feed's own name, so the message can only have taken it from the subscription.
  const name = 'Team'
  const subscriptions = window.getByRole('list', { name: copy.feeds.listLabel }).getByRole('listitem')
  await subscribe(window, ADDRESS, name)
  await expect(subscriptions).toHaveCount(1)
  // The form clears only after the cache write that follows the row; typing before then is wiped.
  await expect(window.getByRole('textbox', { name: copy.feeds.url })).toHaveValue('')

  await subscribe(window, ADDRESS)
  await expect(window.getByRole('textbox', { name: copy.feeds.url })).toHaveAccessibleDescription(
    copy.feeds.failure.duplicate.replace('{{name}}', name),
  )
  await expect(subscriptions).toHaveCount(1)
})
