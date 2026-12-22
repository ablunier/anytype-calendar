import { useEffect, useRef, useState } from 'react'
import { type PushedSource, usePushedState } from './usePushedState'

interface Pending<T> {
  value: T
  /** What main had pushed when the change was made; a different push means main has answered. */
  basis: T | undefined
}

/**
 * A preference main owns, which keeps a change the user just made until main pushes a value of
 * its own, and `fallback` until main first answers. A change is worked out from the latest
 * value saved, not from the last one drawn, so two changes made before main answers both count,
 * whatever renders in between. `save` goes outside a state updater, which React may run twice.
 */
export function usePendingPushedState<T>(
  source: PushedSource<T | null>,
  fallback: () => T,
  save: (value: T) => void,
): [T, (change: (current: T) => T) => void] {
  const pushed = usePushedState(source) ?? undefined
  const [initial] = useState(fallback)
  const [pending, setPending] = useState<Pending<T>>()

  const latest = useRef(pushed ?? initial)
  useEffect(() => {
    if (pushed !== undefined) latest.current = pushed
  }, [pushed])

  const value = pending && pending.basis === pushed ? pending.value : (pushed ?? initial)
  const update = (change: (current: T) => T): void => {
    const next = change(latest.current)
    latest.current = next
    setPending({ value: next, basis: pushed })
    save(next)
  }
  return [value, update]
}
