import { type PushedRead, usePushedRead } from '@renderer/hooks/usePushedState'
import type { EventsSnapshot } from '@shared/ipc'

export function useEvents(): PushedRead<EventsSnapshot> {
  return usePushedRead(window.api.events)
}
