# Anytwo support

Anytwo is the successor of Anytype, by the same company: a new app on a new database, which
Anytype's data reaches only through a one-way migration. This page says what we decided about
supporting it, what we wait for, and what is left for later. The work is in the
[2.0 milestone](https://github.com/ablunier/anytype-calendar/milestone/3).

The facts below are as of 28 December 2026, when Anytwo was not public yet.

## What we build on

Anytwo's data is served by [`any`](https://github.com/anyproto/any), an open-source server that
runs on the user's computer, inside the desktop app or on its own (`any run`). Its local HTTP API
is not a newer version of Anytype's: routes, ids, filters and errors all differ. It is a
developer preview, so any of it may change.

The design docs in its repo are ahead of <https://docs.any.org>. The ones that matter here:

- [Local auth](https://github.com/anyproto/any/blob/main/docs/32-local-auth.md): how a tool asks for a key
- [Object model](https://github.com/anyproto/any/blob/main/docs/29-client-model.md): types, collections and properties
- [Descriptors](https://github.com/anyproto/any/blob/main/docs/27-descriptors.md): date, duration and period formats
- [Well-known bundles](https://github.com/anyproto/any/blob/main/docs/28-well-known-bundles.md): the built-in Task, Meeting and Journal
- [Saved views](https://github.com/anyproto/any/blob/main/docs/24-data-views.md)

## Decisions

### The product

- **One app, two backends.** Users will move at different times, and the domain, the calendar's
  screens and `feeds` serve both. `feeds` does not change.
- **One connection at a time.** The app remembers the key and the Selection of each, so
  switching is quick. Drawing both together could come later.
- **1.0 is for Anytype only.** Anytwo support is 2.0, so 1.0 does not depend on Any's schedule.
- **2.0 edits from its first release:** move, create, tick and change dates. A read-only
  calendar would be a step back for whoever migrates.
- **The app's name, id and repo stay** until Anytwo has a final name
  ([#170](https://github.com/ablunier/anytype-calendar/issues/170)).

### Connecting

- **We use the server Anytwo already runs, and never bundle our own.** A server of ours would
  need the user's recovery phrase, which is full control of their account, and would sync a
  second copy of their data. So Anytwo has to be running, as Anytype does today.
- **We always ask for a key**, even while the server answers without one. The user then chooses
  the spaces and whether we may write, and can revoke it.
- **We look for the server** at the address the user set, then at the default port, then at the
  one `any` records in its data folder.
- A server started with `any run` works too. We do not advertise it.

### Dates

- **Duration and Deadline belong to our own model**, not to the Anytwo adapters, and ship for
  Anytype first, in 1.x
  ([#154](https://github.com/ablunier/anytype-calendar/issues/154),
  [#156](https://github.com/ablunier/anytype-calendar/issues/156)). Anytwo's Meeting has a start
  and a duration but no end date; its Task has a planned day and a deadline.
- **A Deadline is a marker of its own**, as in Todoist: always all-day, and never dragged.
- **Dated collections can be Sources**, not only dated types. In Anytwo a journal entry or a deal
  is a plain page filed under a collection, and the collection has the date.
- **A `period` property** can be a Source's From and To at once.
- **The property's format says whether a date has a time**, so the user is not asked. Task's two
  dates are plain days, so Anytwo's own tasks are all-day.

### People who migrate

- **They go through onboarding again**, with Task, Meeting and Journal suggested. How ids come
  through the migration is not documented, so the old Selection is kept but not converted.

### How we work

- **A new client, `@ablunier/any-client`**, in its own repo. It would share almost nothing with
  `@ablunier/anytype-client`.
- **A throwaway spike comes first**
  ([#158](https://github.com/ablunier/anytype-calendar/issues/158)), and the shared code is made
  backend-neutral only once it has shown what differs.
- **CI tests the adapters against a pinned `any` binary.** We have no access to Anytwo's test
  builds, so this is the main check until it is public.

## What we wait for

| Waiting for | Holds up |
| --- | --- |
| A release of `any` with keys ([PR #395](https://github.com/anyproto/any/pull/395), merged, not in v0.8.0) | The CI tests ([#163](https://github.com/ablunier/anytype-calendar/issues/163)); the spike can build `main` |
| Anytwo in public, with a window to approve keys | The 2.0 beta ([#171](https://github.com/ablunier/anytype-calendar/issues/171)) |
| Anytwo's final name | The app's name and copy ([#170](https://github.com/ablunier/anytype-calendar/issues/170)) |
| A documented link that opens an object in the app | "Open in Anytwo", hidden until then |
| The migration from Anytype, and what it does to ids | Converting a Selection |

**2.0 beta** ships once Anytwo is public with keys. **Stable 2.0** follows when the whole flow has
been tried by hand on the real app. Neither waits for Any to call its API stable, and 1.x goes on
if Anytwo is late.

## Later

No issues yet, on purpose:

- Saved views as Sources, as Queries are for Anytype. The server does not interpret a view, so we
  would have to follow the conventions of Anytwo's own app.
- Adding a new object to a collection other than its Source's
- Live updates, through the server's subscriptions
- "Open in Anytwo"
- Converting an Anytype Selection after a migration
- Anytype and Anytwo on the calendar at the same time
