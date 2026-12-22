import type { SchemaSnapshot } from '@shared/ipc'
import { type PushedRead, usePushedRead } from './usePushedState'

export function useSchemaSync(): PushedRead<SchemaSnapshot> {
  return usePushedRead(window.api.schema)
}
