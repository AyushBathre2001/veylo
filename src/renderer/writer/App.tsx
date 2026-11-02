import { useCallback, useEffect, useState } from 'react'
import type { OllamaStatus } from '@shared/contracts'
import type { Action, Settings } from '@shared/defaults'
import { MAX_INPUT_CHARS } from '@shared/limits'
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
  const [copied, setCopied] = useState(false)

  const refreshStatus = useCallback(async () => {
    setStatus(await window.localwrite.getStatus())
  }, [])

  const { output, error, running, elapsed, run, cancel, reset } = useWrite(
    settings?.model,
    (e) => {
      if (e.code === 'OLLAMA_UNAVAILABLE' || e.code === 'MODEL_MISSING') void refreshStatus()
    }
  )

  useEffect(() => {
    void window.localwrite.getSettings().then(setSettings)
    void refreshStatus()
    window.addEventListener('focus', refreshStatus)
    return () => window.removeEventListener('focus', refreshStatus)
  }, [refreshStatus])

  const copy = async (): Promise<void> => {
    if (!output) return
    await navigator.clipboard.writeText(output.text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const clear = (): void => {
    setInput('')
    reset()
  }

  const changeModel = async (model: string): Promise<void> => {
    reset()
    setSettings((await window.localwrite.updateSettings({ model })).settings)
    void refreshStatus()
  }

  const onAction = (a: Action): void => {
    setCopied(false)
    void run(a, input)
  }

  const tooLong = input.length > MAX_INPUT_CHARS
  const canRun = input.trim().length > 0 && !tooLong && !running
  const modelOptions = status?.models ?? []
  const currentModel = settings?.model ?? ''
  const active = running ?? output?.action ?? settings?.defaultAction
  const used = Math.min(100, (input.length / MAX_INPUT_CHARS) * 100)

  return (
    <main className="flex h-screen flex-col gap-3 overflow-hidden bg-slate-100 p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AppMark className="size-9" />
          <div>
            <h1 className="text-base font-semibold tracking-tight">Veylo</h1>
            <p className="text-xs text-slate-600">Correct it, or restyle the same sentence. Stays on this computer.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={status} />
          <button className="text-xs font-medium text-blue-800 underline" onClick={() => void window.localwrite.openSettings()}>
            Settings
          </button>
        </div>
      </header>

      {status && !status.ok && status.error && (
        <Banner tone="error" title="Ollama is not available">
          {status.error.message}{' '}
          <button className="underline" onClick={() => void refreshStatus()}>
            Retry
          </button>
        </Banner>
      )}
      {status?.ok && !status.modelInstalled && (
        <Banner tone="warn" title={`Model "${currentModel}" is not installed`}>
          {modelOptions.length > 0 ? 'Pick an installed model below, or run ' : 'Run '}
          <code className="rounded bg-slate-100 px-1">ollama pull {currentModel}</code>.
        </Banner>
      )}

      <label className="flex items-center gap-2 text-sm text-slate-600">
        Model
        <select
          className="field min-w-0 flex-1"
          value={currentModel}
          onChange={(e) => void changeModel(e.target.value)}
          disabled={!!running}
        >
          {!modelOptions.includes(currentModel) && currentModel && (
            <option value={currentModel}>{currentModel} (not installed)</option>
          )}
          {modelOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>

      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <label htmlFor="input" className="text-sm font-medium">
          Your text
        </label>
        <textarea
          id="input"
          className="field min-h-0 w-full flex-1 resize-none"
          placeholder="Type or paste text here"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!!running}
        />
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"
            title={`${input.length} of ${MAX_INPUT_CHARS} characters`}
          >
            <div
              className={`h-full rounded-full transition-[width] ${tooLong ? 'bg-red-700' : 'bg-blue-700'}`}
              style={{ width: input.length === 0 ? '0%' : `max(6px, ${used}%)` }}
            />
          </div>
          <span className={tooLong ? 'font-medium text-red-800' : ''}>
            {input.length} / {MAX_INPUT_CHARS}
            {tooLong ? ' (too long)' : ''}
          </span>
          <button className="font-medium text-blue-800 underline disabled:opacity-40" onClick={clear} disabled={!input && !output}>
            Clear
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2" role="group" aria-label="Actions">
        {ACTION_LIST.slice(0, 1).map((a) => (
          <WriterAction key={a} action={a} active={a === active} canRun={canRun} onAction={onAction} />
        ))}
        <div className="grid grid-cols-4 gap-2">
          {ACTION_LIST.slice(1).map((a) => (
            <WriterAction key={a} action={a} active={a === active} canRun={canRun} onAction={onAction} />
          ))}
        </div>
      </div>

      {error && (
        <Banner tone="error" title="Something went wrong">
          {error.message}
        </Banner>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">
            {output ? ACTION_LABELS[output.action] : 'Result'}
          </span>
          {output && (
            <span className="text-xs text-slate-600">
              {output.model} · {(output.durationMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>
        <div
          className={`min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-xl border bg-white p-3 text-sm shadow-sm ${
            output && !running ? 'border-blue-200' : 'border-slate-200'
          }`}
          aria-live="polite"
        >
          {running ? (
            <Working label={ACTION_LABELS[running]} elapsed={elapsed} onCancel={cancel} />
          ) : output ? (
            <span className="rise block">{output.text}</span>
          ) : (
            <span className="text-slate-600">The revised text appears here.</span>
          )}
        </div>
        <div className="flex justify-end">
          <button onClick={() => void copy()} disabled={!output || !!running} className="btn">
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </main>
  )
}

function WriterAction({
  action,
  active,
  canRun,
  onAction
}: {
  action: Action
  active: boolean
  canRun: boolean
  onAction: (action: Action) => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={() => onAction(action)}
      disabled={!canRun}
      aria-pressed={active}
      className={`rounded-xl px-3 py-2 text-left shadow-sm transition active:translate-y-px disabled:opacity-40 ${
        active
          ? 'bg-blue-700 text-white'
          : 'border border-slate-300 bg-white text-slate-800 enabled:hover:border-slate-400 enabled:hover:bg-slate-50'
      }`}
    >
      <span className="block text-sm font-medium">{ACTION_SHORT[action]}</span>
      <span className={`mt-0.5 block truncate text-xs font-normal ${active ? 'text-blue-100' : 'text-slate-600'}`}>
        {ACTION_HINTS[action]}
      </span>
    </button>
  )
}
