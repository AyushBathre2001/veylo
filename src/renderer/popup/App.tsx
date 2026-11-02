import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApplyResult, OllamaStatus } from '@shared/contracts'
import type { Action, Settings } from '@shared/defaults'
import type { PopupSession } from '@shared/ipc'
import iconUrl from '../assets/icon.png'
import { AppMark } from '../components/AppMark'
import { Banner } from '../components/Banner'
import { StatusBadge } from '../components/StatusBadge'
import { ACTION_HINTS, ACTION_LABELS, ACTION_LIST, ACTION_SHORT } from '../lib/actions'
import { Working } from '../components/Working'
import { useWrite } from '../lib/useWrite'

export function App(): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [status, setStatus] = useState<OllamaStatus | null>(null)
  const [input, setInput] = useState('')
  const [action, setAction] = useState<Action>('correct')
  const [targetName, setTargetName] = useState('')
  const [copied, setCopied] = useState(false)
  const [canApply, setCanApply] = useState(false)
  const [replaceField, setReplaceField] = useState(false)
  const [presentation, setPresentation] = useState<'chip' | 'card'>('card')
  const [applying, setApplying] = useState(false)
  const [applyFailure, setApplyFailure] = useState<Extract<ApplyResult, { ok: false }> | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const refreshStatus = useCallback(async () => {
    setStatus(await window.localwrite.getStatus())
  }, [])

  const { output, error, running, elapsed, run, cancel, reset, present } = useWrite(settings?.model)

  const runAction = useCallback(
    (a: Action, text: string): void => {
      setAction(a)
      setCopied(false)
      if (text.trim()) void run(a, text)
    },
    [run]
  )

  const copy = useCallback(async (): Promise<void> => {
    if (!output) return
    await navigator.clipboard.writeText(output.text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }, [output])

  const dismiss = useCallback((): void => {
    cancel()
    void window.localwrite.hidePopup()
  }, [cancel])

  // Replaces the original selection. The main process hides this window, switches back to the
  // original app, verifies the selection is unchanged (unless forced), and pastes.
  const apply = useCallback(
    async (force: boolean): Promise<void> => {
      if (!output || !canApply || applying) return
      setApplying(true)
      setApplyFailure(null)
      const result = await window.localwrite.apply({ text: output.text, force })
      setApplying(false)
      if (!result.ok) setApplyFailure(result)
    },
    [output, canApply, applying]
  )

  // Each hotkey press delivers a fresh session: reset, then auto-run the default action.
  const onSession = useRef<(s: PopupSession) => void>(() => {})
  onSession.current = (s) => {
    reset()
    setCopied(false)
    setApplyFailure(null)
    setApplying(false)
    setCanApply(s.canApply)
    setReplaceField(!!s.replaceField)
    setPresentation(s.presentation === 'chip' ? 'chip' : 'card')
    setInput(s.text)
    setAction(s.action)
    setTargetName(s.targetName)
    void refreshStatus()
    void window.localwrite.getSettings().then(setSettings)
    if (s.suggestion) {
      present(
        { text: s.suggestion.text, action: s.action, model: s.suggestion.model, durationMs: s.suggestion.durationMs },
        s.text
      )
    } else if (s.text.trim()) void run(s.action, s.text)
    else setTimeout(() => inputRef.current?.focus(), 0)
  }
  useEffect(() => window.localwrite.onPopupSession((s) => onSession.current(s)), [])

  useEffect(() => {
    const bg = presentation === 'chip' ? 'transparent' : ''
    document.documentElement.style.background = bg
    document.body.style.background = bg
  }, [presentation])

  const drag = useRef<{
    sx: number
    sy: number
    wx: number
    wy: number
    px: number
    py: number
    moved: boolean
    ready: boolean
  } | null>(null)
  const onDragDown = (event: React.PointerEvent): void => {
    const start = {
      sx: event.screenX,
      sy: event.screenY,
      wx: 0,
      wy: 0,
      px: event.screenX,
      py: event.screenY,
      moved: false,
      ready: false
    }
    drag.current = start
    event.currentTarget.setPointerCapture(event.pointerId)
    void window.localwrite.getPopupBounds().then((bounds) => {
      if (drag.current !== start || !bounds) return
      start.wx = bounds.x
      start.wy = bounds.y
      start.sx = start.px
      start.sy = start.py
      start.ready = true
    })
  }
  const onDragMove = (event: React.PointerEvent): void => {
    const current = drag.current
    if (!current) return
    current.px = event.screenX
    current.py = event.screenY
    if (Math.hypot(event.screenX - current.sx, event.screenY - current.sy) > 4) current.moved = true
    if (current.ready && current.moved) {
      void window.localwrite.movePopup(current.wx + event.screenX - current.sx, current.wy + event.screenY - current.sy)
    }
  }
  const finishDrag = (open: boolean): void => {
    const moved = drag.current?.moved ?? false
    drag.current = null
    if (open && !moved) {
      void window.localwrite.expandPopup().then(() => setPresentation('card'))
    }
  }

  // Keyboard: Esc dismisses; 1/2/3 switch action; Ctrl+C copies the result when nothing is selected.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const inTextarea = e.target instanceof HTMLTextAreaElement
      if (e.key === 'Escape') {
        e.preventDefault()
        dismiss()
      } else if (e.key === 'Enter' && (e.ctrlKey || !inTextarea) && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        void apply(false)
      } else if (!inTextarea && !e.ctrlKey && !e.altKey && !e.metaKey && '123'.includes(e.key) && e.key) {
        runAction(ACTION_LIST[Number(e.key) - 1], input)
      } else if (e.ctrlKey && e.key.toLowerCase() === 'c' && !inTextarea) {
        if (!window.getSelection()?.toString()) {
          e.preventDefault()
          void copy()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dismiss, runAction, input, copy, apply])

  const offline = status && !status.ok
  const missingModel = status?.ok && !status.modelInstalled

  if (presentation === 'chip') {
    return (
      <button
        type="button"
        aria-label="Open Veylo"
        className="flex h-screen w-screen cursor-pointer items-center justify-center bg-transparent"
        onPointerDown={onDragDown}
        onPointerMove={onDragMove}
        onPointerUp={() => finishDrag(true)}
        onPointerCancel={() => finishDrag(false)}
      >
        <img src={iconUrl} alt="" className="pointer-events-none size-10 rounded-full shadow-lg ring-1 ring-white/90" />
      </button>
    )
  }

  return (
    <main className="flex h-screen flex-col gap-2 bg-slate-100 p-2.5">
      <header
        className="flex cursor-grab items-center justify-between gap-2 active:cursor-grabbing"
        onPointerDown={onDragDown}
        onPointerMove={onDragMove}
        onPointerUp={() => finishDrag(false)}
        onPointerCancel={() => finishDrag(false)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <AppMark className="size-5" />
          <h1 className="text-sm font-semibold tracking-tight">Veylo</h1>
          {targetName && (
            <span className="truncate rounded-full bg-white px-2 py-0.5 text-xs text-slate-600 shadow-sm">
              {targetName}
            </span>
          )}
        </div>
        <StatusBadge status={status} />
      </header>

      {offline && status.error && (
        <Banner tone="error" title="Ollama is not available">
          {status.error.message}
        </Banner>
      )}
      {missingModel && (
        <Banner tone="warn" title={`Model "${settings?.model}" is not installed`}>
          Run <code className="rounded bg-slate-100 px-1">ollama pull {settings?.model}</code>.
        </Banner>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="original" className="text-xs font-medium text-slate-600">
          Original
        </label>
        <textarea
          id="original"
          ref={inputRef}
          className="field h-14 w-full resize-none"
          placeholder="Select text in any app and press the hotkey, or type here"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!!running}
        />
      </div>

      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Actions">
        {ACTION_LIST.map((a, i) => (
          <button
            key={a}
            onClick={() => runAction(a, input)}
            disabled={!input.trim() || !!running}
            aria-pressed={a === action}
            title={`${ACTION_HINTS[a]}. Press ${i + 1}`}
            className={`rounded-lg px-2 py-1.5 text-left text-xs font-medium shadow-sm transition active:translate-y-px disabled:opacity-40 ${
              a === action
                ? 'bg-blue-700 text-white'
                : 'border border-slate-300 bg-white text-slate-800 enabled:hover:border-slate-400 enabled:hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center justify-between gap-1">
              {ACTION_SHORT[a]}
              <kbd className={a === action ? 'kbd border-blue-500 bg-blue-800 text-blue-50' : 'kbd'}>{i + 1}</kbd>
            </span>
            <span className={`mt-0.5 block truncate font-normal ${a === action ? 'text-blue-100' : 'text-slate-600'}`}>
              {ACTION_HINTS[a]}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <Banner tone="error" title="Something went wrong">
          {error.message}
        </Banner>
      )}
      {applyFailure && (
        <Banner
          tone={applyFailure.error.code === 'SELECTION_CHANGED' ? 'warn' : 'error'}
          title={applyFailure.error.code === 'SELECTION_CHANGED' ? 'Selection changed' : 'Could not apply'}
        >
          {applyFailure.error.message}
          {applyFailure.error.code === 'SELECTION_CHANGED' && (
            <span className="mt-1 flex gap-3">
              <button className="underline" onClick={() => void apply(true)}>
                Apply anyway
              </button>
              <button className="underline" onClick={() => void copy()}>
                {copied ? 'Copied' : 'Copy instead'}
              </button>
            </span>
          )}
        </Banner>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-2 text-xs font-medium text-slate-600">
          <span className="shrink-0">{output && !running ? ACTION_LABELS[output.action] : 'Suggestion'}</span>
          {output && !running && (
            <span className="truncate font-normal">
              {output.model} · {(output.durationMs / 1000).toFixed(1)}s
            </span>
          )}
        </span>
        <div
          className={`min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-xl border bg-white p-3 text-sm shadow-sm ${
            output && !running ? 'border-blue-200' : 'border-slate-200'
          }`}
          aria-live="polite"
        >
          {running ? (
            <Working label={ACTION_LABELS[running]} elapsed={elapsed} onCancel={cancel} />
          ) : (
            <span data-testid="suggestion" className={output ? 'rise block' : undefined}>
              {output ? output.text : <span className="text-slate-600">The revised text appears here.</span>}
            </span>
          )}
        </div>
      </div>

      <footer className="flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-slate-600">
          {canApply ? (
            replaceField ? (
              <>
                Apply replaces the whole field · <kbd className="kbd">Esc</kbd>
              </>
            ) : (
              <>
                <kbd className="kbd">Enter</kbd> apply · <kbd className="kbd">Esc</kbd> dismiss
              </>
            )
          ) : (
            <>
              <kbd className="kbd">Esc</kbd> dismiss
            </>
          )}
        </span>
        <button onClick={dismiss} className="btn px-2.5 py-1">
          Dismiss
        </button>
        <button onClick={() => void copy()} disabled={!output || !!running} className="btn px-2.5 py-1">
          {copied ? 'Copied' : 'Copy'}
        </button>
        {canApply && (
          <button
            data-testid="apply"
            onClick={() => void apply(false)}
            disabled={!output || applying || !!running}
            className="btn-primary px-3 py-1"
          >
            {applying ? 'Applying…' : 'Apply'}
          </button>
        )}
      </footer>
    </main>
  )
}
