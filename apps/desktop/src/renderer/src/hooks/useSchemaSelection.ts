import type { SchemaSelectionSnapshot } from '@shared/ipc'
import { type PushedRead, usePushedRead } from './usePushedState'

export function useSchemaSelection(): PushedRead<SchemaSelectionSnapshot> {
  return usePushedRead(window.api.schemaSelection)
}
