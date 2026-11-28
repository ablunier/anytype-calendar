import { feedEventsFor, feedsFor, subscriptionKey } from '@renderer/lib/feeds'
import { type FeedsAddResult, type FeedsSnapshot, IpcChannel } from '@shared/ipc'
import { describe, expect, test } from 'vitest'
import { type CalendarHarness, setUpCalendarHarness } from '../test/calendar-harness'

const { launch } = setUpCalendarHarness()

const feedsReply = async (calendar: CalendarHarness) => (await calendar.invoke(IpcChannel.feedsGet)) as FeedsSnapshot

const feedsBroadcasts = (calendar: CalendarHarness) => calendar.broadcasts(IpcChannel.feedsChanged) as FeedsSnapshot[]

const subscriptionsIn = async (calendar: CalendarHarness) => feedsFor(await feedsReply(calendar), Date.now())

const eventsIn = async (calendar: CalendarHarness) => feedEventsFor(await feedsReply(calendar))

async function addFeed(calendar: CalendarHarness, url: string, name = '') {
  const outcome = (await calendar.invoke(IpcChannel.feedsAdd, { url, name })) as FeedsAddResult
  if (!outcome.ok) throw new Error(`the feed was refused: ${JSON.stringify(outcome)}`)
  return outcome.id
}

describe('subscribing to a feed', () => {
  test('adds it, named as asked, and broadcasts it with its host and no address', async () => {
    const calendar = await launch()

    const outcome = await calendar.invoke(IpcChannel.feedsAdd, { url: 'https://example.com/team.ics', name: 'Team' })

    expect(outcome).toEqual({ ok: true, id: expect.stringMatching(/^[0-9a-f]+$/) })
    const [added] = await subscriptionsIn(calendar)
    expect(added).toMatchObject({ name: 'Team', host: 'example.com', status: { state: 'synced' } })
    expect(JSON.stringify(await feedsReply(calendar))).not.toContain('team.ics')
    expect(feedsBroadcasts(calendar).at(-1)).toEqual(await feedsReply(calendar))
  })

  test('refuses an address that is not a calendar, and saves nothing', async () => {
    const calendar = await launch()

    const outcome = await calendar.invoke(IpcChannel.feedsAdd, { url: 'https://example.com/page', name: '' })

    expect(outcome).toEqual({ ok: false, failure: 'not-calendar' })
    expect(await subscriptionsIn(calendar)).toEqual([])
  })

  test.each([
    ['http', 'http://example.com/team.ics'],
    ['http and its default port', 'http://example.com:80/team.ics'],
    ['a default port', 'https://example.com:443/team.ics'],
    ['https again', 'https://example.com/team.ics'],
  ])('refuses the same address a second time, written with %s', async (_way, again) => {
    const calendar = await launch()
    await addFeed(calendar, 'https://example.com/team.ics', 'Team')

    const outcome = await calendar.invoke(IpcChannel.feedsAdd, { url: again, name: 'Copy' })

    expect(outcome).toEqual({ ok: false, failure: 'duplicate', name: 'Team' })
    expect((await subscriptionsIn(calendar)).map(({ name }) => name)).toEqual(['Team'])
  })
})

describe('editing a subscription', () => {
  test('renames and recolours it, keeping its address', async () => {
    const calendar = await launch()
    const id = await addFeed(calendar, 'https://example.com/team.ics', 'Team')

    const outcome = await calendar.invoke(IpcChannel.feedsEdit, { id, name: 'Crew', colour: 'red' })

    expect(outcome).toEqual({ ok: true })
    expect(feedsBroadcasts(calendar).at(-1)).toEqual(await feedsReply(calendar))
    expect((await subscriptionsIn(calendar))[0]).toMatchObject({ name: 'Crew', colour: 'red', host: 'example.com' })
  })

  test('points it at another address', async () => {
    const calendar = await launch()
    const id = await addFeed(calendar, 'https://example.com/team.ics', 'Team')

    const outcome = await calendar.invoke(IpcChannel.feedsEdit, { id, url: 'https://other.example/team.ics' })

    expect(outcome).toEqual({ ok: true })
    expect(feedsBroadcasts(calendar).at(-1)).toEqual(await feedsReply(calendar))
    expect((await subscriptionsIn(calendar))[0]).toMatchObject({ name: 'Team', host: 'other.example' })
  })

  test('refuses an address another subscription has', async () => {
    const calendar = await launch()
    await addFeed(calendar, 'https://example.com/team.ics', 'Team')
    const id = await addFeed(calendar, 'https://other.example/a.ics', 'Other')

    const outcome = await calendar.invoke(IpcChannel.feedsEdit, { id, url: 'http://example.com/team.ics' })

    expect(outcome).toEqual({ ok: false, failure: 'duplicate', name: 'Team' })
    expect((await subscriptionsIn(calendar))[1]).toMatchObject({ host: 'other.example' })
  })
})

describe('refreshing', () => {
  test('reads every feed again and broadcasts the new read time', async () => {
    const calendar = await launch()
    await addFeed(calendar, 'https://example.com/team.ics', 'Team')
    const sentBefore = feedsBroadcasts(calendar).length

    await calendar.invoke(IpcChannel.feedsRefresh)

    const states = feedsBroadcasts(calendar)
      .slice(sentBefore)
      .map((snapshot) => feedsFor(snapshot, Date.now())[0]?.status.state)
    expect(states).toEqual(['syncing', 'synced'])
    expect(feedsBroadcasts(calendar).at(-1)).toEqual(await feedsReply(calendar))
  })
})

describe('removing a subscription', () => {
  test('drops it and its events, and broadcasts the change', async () => {
    const calendar = await launch()
    const id = await addFeed(calendar, 'https://example.com/team.ics', 'Team')
    await addFeed(calendar, 'https://other.example/a.ics', 'Other')
    expect((await eventsIn(calendar)).some((event) => event.space === subscriptionKey(id))).toBe(true)

    await calendar.invoke(IpcChannel.feedsRemove, id)

    expect((await subscriptionsIn(calendar)).map(({ name }) => name)).toEqual(['Other'])
    expect((await eventsIn(calendar)).some((event) => event.space === subscriptionKey(id))).toBe(false)
    expect(feedsBroadcasts(calendar).at(-1)).toEqual(await feedsReply(calendar))
  })
})

describe('restarting over the same userData', () => {
  test('keeps the subscriptions in their order, and still refuses their addresses', async () => {
    const first = await launch()
    const keptId = await addFeed(first, 'https://example.com/team.ics', 'Team')
    await addFeed(first, 'https://other.example/a.ics', 'Other')
    await first.invoke(IpcChannel.feedsEdit, { id: keptId, name: 'Crew' })
    await first.settle()

    const second = await launch()

    expect((await subscriptionsIn(second)).map(({ name, host }) => [name, host])).toEqual([
      ['Crew', 'example.com'],
      ['Other', 'other.example'],
    ])
    expect(await second.invoke(IpcChannel.feedsAdd, { url: 'http://example.com/team.ics', name: '' })).toEqual({
      ok: false,
      failure: 'duplicate',
      name: 'Crew',
    })
  })

  test('forgets a removed subscription', async () => {
    const first = await launch()
    const id = await addFeed(first, 'https://example.com/team.ics', 'Team')
    await first.invoke(IpcChannel.feedsRemove, id)
    await first.settle()

    const second = await launch()

    expect(await subscriptionsIn(second)).toEqual([])
  })
})
