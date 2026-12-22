import type { EventsSnapshot } from '@shared/ipc'
import { type PushedRead, usePushedRead } from './usePushedState'

export function useEvents(): PushedRead<EventsSnapshot> {
  return usePushedRead(window.api.events)
}
