import { useEffect, useRef, useState } from 'react'
import { type PushedRead, type PushedSource, usePushedRead } from './usePushedState'

interface Pending<T> {
  value: T
  /** Each push is a new read, even of an equal value, so a different one means main has answered with a value. */
  basis: PushedRead<T | null> | undefined
}

/**
 * A change is worked out from the latest value saved, not from the last one drawn, so two
 * changes made before main answers both count, whatever renders in between. `save` goes
 * outside a state updater, which React may run twice.
 */
export function usePendingPushedState<T>(
  source: PushedSource<T | null>,
  fallback: () => T,
  save: (value: T) => void,
): [T, (change: (current: T) => T) => void] {
  const read = usePushedRead(source)
  const pushed = read.value ?? undefined
  const basis = pushed === undefined ? undefined : read
  const [initial] = useState(fallback)
  const [pending, setPending] = useState<Pending<T>>()

  const latest = useRef(pushed ?? initial)
  useEffect(() => {
    if (pushed !== undefined) latest.current = pushed
  }, [pushed])

  const value = pending && pending.basis === basis ? pending.value : (pushed ?? initial)
  const update = (change: (current: T) => T): void => {
    const next = change(latest.current)
    latest.current = next
    setPending({ value: next, basis })
    save(next)
  }
  return [value, update]
}
