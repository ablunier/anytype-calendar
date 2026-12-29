import { useLayoutEffect, useRef, useState } from 'react'
import { type PushedRead, type PushedSource, usePushedRead } from './usePushedState'

/** `Unsaved` is what main pushes for a preference never saved, which cannot itself be saved. */
export interface PreferenceSource<T, Unsaved = never> extends PushedSource<T | Unsaved> {
  save(value: T): Promise<void>
}

interface Pending<T> {
  value: T
  /** Each push is a new read, even of an equal value, so a different one means main has answered with a value. */
  basis: PushedRead<unknown> | undefined
  id: number
}

/**
 * A change is worked out from the latest value saved, not from the last one drawn, so two
 * changes made before main answers both count, whatever renders in between. While a save is
 * in flight, a push is at most the echo of an earlier save, so it replaces neither the
 * pending value nor the latest one. A rejected save is dropped and the pushed value shows again.
 * `source.save` goes outside a state updater, which React may run twice.
 * `isUnsaved` picks out the push saying nothing was ever saved, which leaves the fallback and
 * any change made; without it every push is a value, `null` included.
 */
export function usePendingPushedState<T, Unsaved = never>(
  source: PreferenceSource<T, Unsaved>,
  fallback: () => T,
  isUnsaved?: (pushed: T | Unsaved) => pushed is Unsaved,
): [T, (change: (current: T) => T) => void] {
  const read = usePushedRead(source)
  const pushed = read.value === undefined || isUnsaved?.(read.value) ? undefined : (read.value as T)
  const basis = pushed === undefined ? undefined : read
  const [initial] = useState(fallback)
  const [pending, setPending] = useState<Pending<T>>()

  const saved = pushed === undefined ? initial : pushed

  const latest = useRef(saved)
  const inFlight = useRef(0)
  const lastId = useRef(0)
  const shown = useRef(saved)
  shown.current = saved

  // A layout effect, so a click right after a push is worked out from it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a push is a new `basis`, even of an equal value.
  useLayoutEffect(() => {
    if (inFlight.current > 0) {
      setPending((current) => (current && current.basis !== basis ? { ...current, basis } : current))
    } else if (pushed !== undefined) {
      latest.current = pushed
    }
  }, [basis])

  const value = pending && pending.basis === basis ? pending.value : saved
  const update = (change: (current: T) => T): void => {
    const next = change(latest.current)
    latest.current = next
    const id = ++lastId.current
    setPending({ value: next, basis, id })
    inFlight.current++
    source.save(next).then(
      () => {
        inFlight.current--
      },
      (error: unknown) => {
        inFlight.current--
        console.error('Saving a preference failed', error)
        if (lastId.current !== id) return
        latest.current = shown.current
        setPending((current) => (current?.id === id ? undefined : current))
      },
    )
  }
  return [value, update]
}
