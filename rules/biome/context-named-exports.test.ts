import { expect, test } from 'vitest'
import { lintBaseline, lintWithPlugin } from '../support/biome'

const plugin = 'context-named-exports'

test('reports every kind of exported declaration that does not name its context', () => {
  const { reported } = lintWithPlugin(plugin, {
    'packages/auth/domain/model/x.ts': [
      'export class Session {}',
      'export function hint(key: string) { return key }',
      'export const LIMIT = 1, AuthOk = 2, other = 3',
      'export interface Grant { all: boolean }',
      'export type Phase = string',
      'export abstract class Base {}',
      'export enum Kind { A }',
      '',
    ].join('\n'),
    'packages/feeds/infrastructure/http/x.ts': 'export const fetchText = 1\n',
  })
  expect(reported).toEqual([
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/auth/domain/model/x.ts',
    'packages/feeds/infrastructure/http/x.ts',
  ])
})

test('passes names that carry their context in any case, and what is not exported', () => {
  const { reported } = lintWithPlugin(plugin, {
    'packages/auth/domain/model/x.ts': [
      'export class AuthSession {}',
      'export const IN_MEMORY_AUTH_ACCEPTED_CODE = 1',
      'export function authAccessCanWrite() { const local = 1; return local }',
      'export const describeAuthKey = () => { const inner = 2; return inner }',
      'const helper = 3',
      'export { helper as authHelper }',
      '',
    ].join('\n'),
    'packages/events/application/x.ts': 'export class RescheduleEventsObject {}\n',
    'packages/kernel/application/x.ts': 'export class DispatchGuard {}\n',
    'packages/auth/domain/model/x.test.ts': 'export const fixture = 1\n',
  })
  expect(reported).toEqual([])
})

test('every file of its baseline still breaks it', () => {
  const { reported, baseline } = lintBaseline(plugin)
  expect(new Set(reported)).toEqual(new Set(baseline))
})
