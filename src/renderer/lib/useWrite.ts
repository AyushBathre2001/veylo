import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppError, WriteResult } from '@shared/contracts'
import type { Action } from '@shared/defaults'

export interface Output {
  text: string
  action: Action
  model: string
  durationMs: number
}

/**
 * Runs writing actions through the main process, with loading state, cancellation, and
 * de-duplication (an unchanged text + action + model reuses the previous result).
 */
export function useWrite(model: string | undefined, onError?: (e: AppError) => void) {
  const [output, setOutput] = useState<Output | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const [running, setRunning] = useState<Action | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const requestId = useRef<string | null>(null)
  const lastKey = useRef<string | null>(null)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  useEffect(() => {
    if (!running) return
    setElapsed(0)
    const start = Date.now()
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 500)
    return () => clearInterval(t)
  }, [running])

  const cancel = useCallback(() => {
    if (requestId.current) void window.localwrite.cancel(requestId.current)
  }, [])

  const reset = useCallback(() => {
    cancel()
    setOutput(null)
    setError(null)
    lastKey.current = null
  }, [cancel])

  const run = useCallback(
    async (action: Action, text: string): Promise<void> => {
      // A new request replaces any one still running (e.g. a new hotkey press).
      cancel()
      setError(null)
      const key = `${action}\u0000${model}\u0000${text}`
      if (key === lastKey.current) return

      const id = crypto.randomUUID()
      requestId.current = id
      setRunning(action)
      const result: WriteResult = await window.localwrite.write({ id, action, text })
      if (requestId.current !== id) return // superseded by a newer request
      requestId.current = null
      setRunning(null)

      if (result.ok) {
        lastKey.current = key
        setOutput({ text: result.text, action, model: result.model, durationMs: result.durationMs })
      } else if (result.error.code !== 'CANCELLED') {
        setError(result.error)
        onErrorRef.current?.(result.error)
      }
    },
    [cancel, model]
  )

  const present = useCallback(
    (next: Output, sourceText: string): void => {
      cancel()
      setError(null)
      setRunning(null)
      setOutput(next)
      lastKey.current = `${next.action}\u0000${model}\u0000${sourceText}`
    },
    [cancel, model]
  )

  return { output, error, running, elapsed, run, cancel, reset, present }
}
