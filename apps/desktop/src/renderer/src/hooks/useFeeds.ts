import type { FeedsSnapshot } from '@shared/ipc'
import { type PushedRead, usePushedRead } from './usePushedState'

export function useFeeds(): PushedRead<FeedsSnapshot> {
  return usePushedRead(window.api.feeds)
}
