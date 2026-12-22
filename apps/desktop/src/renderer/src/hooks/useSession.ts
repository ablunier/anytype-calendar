import type { SessionSnapshot } from '@shared/ipc'
import { type PushedRead, usePushedRead } from './usePushedState'

export function useSession(): PushedRead<SessionSnapshot> {
  return usePushedRead(window.api.session)
}
