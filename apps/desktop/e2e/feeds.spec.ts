import type { Page } from '@playwright/test'
import { copy, expect, openSettings, signInWithApiKey, test } from './app'

// The fake gateway answers any `.ics` address with one sample around the month the app starts in.
const ADDRESS = 'https://calendars.example/team.ics'
// Copied from that sample, in in-memory-feeds-gateway.ts.
const SAMPLE_TITLES = ['Weekly team sync', 'Company holiday', 'Call with the New York office']
const SAMPLE_NAME = 'Sample team calendar'

// Settings remounts when the account is first read, dropping what was typed, so wait for that read.
async function openSettingsOnceRead(window: Page): Promise<void> {
  await openSettings(window)
  await expect(window.getByText(copy.config.changesApply)).toBeVisible()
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
  await expect(window.getByRole('list', { name: copy.feeds.listLabel })).toContainText(SAMPLE_NAME)

  await window.getByRole('button', { name: copy.config.backToCalendar }).click()
  const month = window.getByRole('grid', { name: copy.calendar.grid.month })
  for (const title of SAMPLE_TITLES) {
    await expect(month.getByRole('button', { name: title }).first()).toBeVisible()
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

  await subscribe(window, ADDRESS)
  await expect(window.getByRole('textbox', { name: copy.feeds.url })).toHaveAccessibleDescription(
    copy.feeds.failure.duplicate.replace('{{name}}', name),
  )
  await expect(subscriptions).toHaveCount(1)
})
