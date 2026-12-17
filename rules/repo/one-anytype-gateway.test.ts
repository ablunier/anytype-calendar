// Convention: AGENTS.md, "Each context's `infrastructure/anytype/` keeps one gateway". How it reads
// `unsupported` stays its tests' job.
import { expect, test } from 'vitest'
import { readRepoFile, trackedFiles } from '../support/repo'

const message =
  "Keep one Anytype*Gateway per context: add the route to the context's existing gateway. Convention: AGENTS.md"

const gatewaysIn = (source: string) => [...source.matchAll(/\bclass (Anytype\w*Gateway)\b/g)].map((m) => m[1] ?? '')

function gatewaysByContext(files: Record<string, string>): Record<string, string[]> {
  const byContext: Record<string, string[]> = {}
  for (const [path, source] of Object.entries(files)) {
    const context = /^packages\/([^/]+)\/infrastructure\/anytype\//.exec(path)?.[1]
    if (context) byContext[context] = [...(byContext[context] ?? []), ...gatewaysIn(source)]
  }
  return byContext
}

test('reports a context with a second Anytype gateway, in the same file or another', () => {
  const byContext = gatewaysByContext({
    'packages/events/infrastructure/anytype/a.ts': 'export class AnytypeEventsGateway {}',
    'packages/events/infrastructure/anytype/b.ts': 'export class AnytypeEventsQueryGateway {}',
  })
  expect(byContext.events).toHaveLength(2)
})

test('passes one gateway beside other Anytype adapters', () => {
  const byContext = gatewaysByContext({
    'packages/events/infrastructure/anytype/a.ts': 'export class AnytypeEventsGateway {}',
    'packages/events/infrastructure/anytype/w.ts': 'export class AnytypeEventsWriter {}',
  })
  expect(byContext).toEqual({ events: ['AnytypeEventsGateway'] })
})

test("each context's infrastructure/anytype/ keeps one gateway", () => {
  const files = trackedFiles('packages/*/infrastructure/anytype/**/*.ts').filter((path) => !path.endsWith('.test.ts'))
  const byContext = gatewaysByContext(Object.fromEntries(files.map((path) => [path, readRepoFile(path)])))
  expect(
    Object.values(byContext).every((gateways) => gateways.length === 1),
    message,
  ).toBe(true)
})
