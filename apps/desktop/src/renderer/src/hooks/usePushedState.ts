import { useEffect, useState } from 'react'

/** Main only pushes on a change, so a transient rejection at startup would otherwise leave the window failed. */
const READ_RETRIES = 2

/** State main owns and pushes to every window, e.g. `window.api.session`. Must be stable. */
export interface PushedSource<T> {
  get(): Promise<T>
  onChange(listener: (value: T) => void): () => void
}

export interface PushedRead<T> {
  /** Undefined until main first answers or pushes. */
  value: T | undefined
  /** The first read was rejected, even after retries, and nothing has been pushed since. */
  failed: boolean
}

/**
 * Subscribes before asking, and lets a push win over the answer, so a change that lands
 * between the two is never lost. A push after a failed read clears the failure.
 */
export function usePushedRead<T>(source: PushedSource<T>): PushedRead<T> {
  const [read, setRead] = useState<PushedRead<T>>({ value: undefined, failed: false })

  useEffect(() => {
    let active = true
    let pushed = false
    const unsubscribe = source.onChange((next) => {
      pushed = true
      setRead({ value: next, failed: false })
    })
    const ask = (attemptsLeft: number): void => {
      source.get().then(
        (current) => {
          if (active && !pushed) setRead({ value: current, failed: false })
        },
        (error: unknown) => {
          if (!active || pushed) return
          if (attemptsLeft > 0) return ask(attemptsLeft - 1)
          console.error('Reading pushed state failed', error)
          setRead({ value: undefined, failed: true })
        },
      )
    }
    ask(READ_RETRIES)
    return () => {
      active = false
      unsubscribe()
    }
  }, [source])

  return read
}

/** Undefined until main first answers, and after a failed read: for a preference, which keeps its default. */
export function usePushedState<T>(source: PushedSource<T>): T | undefined {
  return usePushedRead(source).value
}
