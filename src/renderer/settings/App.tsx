import { useCallback, useEffect, useState } from 'react'
import type { OllamaStatus } from '@shared/contracts'
import { ACTIONS, DEFAULT_EXCLUDED_APPS, type Action, type Settings } from '@shared/defaults'
import { acceleratorFromKeyEvent } from '@shared/accelerator'
import { AppMark } from '../components/AppMark'
import { Banner } from '../components/Banner'
import { StatusBadge } from '../components/StatusBadge'
import { ACTION_LABELS } from '../lib/actions'

type Note = { tone: 'ok' | 'error'; text: string } | null

export function App(): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [status, setStatus] = useState<OllamaStatus | null>(null)

  const [urlDraft, setUrlDraft] = useState('')
  const [remoteDraft, setRemoteDraft] = useState(false)
  const [urlNote, setUrlNote] = useState<Note>(null)

  const [recording, setRecording] = useState(false)
  const [hotkeyNote, setHotkeyNote] = useState<Note>(null)

  const [excludedDraft, setExcludedDraft] = useState('')
  const [saveNote, setSaveNote] = useState<Note>(null)

  const adopt = useCallback((s: Settings) => {
    setSettings(s)
    setUrlDraft(s.ollamaUrl)
    setRemoteDraft(s.allowRemoteOllama)
    setExcludedDraft(s.excludedApps.join('\n'))
  }, [])

  const refreshStatus = useCallback(async () => setStatus(await window.localwrite.getStatus()), [])

  const reload = useCallback(async () => {
    adopt(await window.localwrite.getSettings())
    await refreshStatus()
  }, [adopt, refreshStatus])

  useEffect(() => {
    void reload()
    // The tray can change "paused" while this window is open.
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [reload])

  /** Saves a partial update; shows the reason and keeps the old value if it is rejected. */
  const save = async (patch: Partial<Omit<Settings, 'hotkey'>>): Promise<boolean> => {
    const r = await window.localwrite.updateSettings(patch)
    adopt(r.settings)
    setSaveNote(r.ok ? null : { tone: 'error', text: r.message ?? 'Could not save.' })
    return r.ok
  }

  const testConnection = async (): Promise<void> => {
    setUrlNote({ tone: 'ok', text: 'Testing…' })
    const r = await window.localwrite.testOllama(urlDraft, remoteDraft)
    setUrlNote(
      r.ok
        ? { tone: 'ok', text: `Connected. ${r.models.length} model${r.models.length === 1 ? '' : 's'} installed.` }
        : { tone: 'error', text: r.error?.message ?? 'Could not connect.' }
    )
  }

  const saveUrl = async (): Promise<void> => {
    const ok = await save({ ollamaUrl: urlDraft.trim(), allowRemoteOllama: remoteDraft })
    if (ok) {
      setUrlNote({ tone: 'ok', text: 'Saved.' })
      await refreshStatus()
    } else setUrlNote(null)
  }

  // Recording a hotkey: suspend the global shortcut so pressing it doesn't trigger Veylo.
  const stopRecording = useCallback(() => {
    setRecording(false)
    void window.localwrite.hotkeyCapture(false)
  }, [])
  const startRecording = (): void => {
    setHotkeyNote(null)
    setRecording(true)
    void window.localwrite.hotkeyCapture(true)
  }
  useEffect(() => {
    if (!recording) return
    const onKey = async (e: KeyboardEvent): Promise<void> => {
      e.preventDefault()
      if (e.key === 'Escape') return stopRecording()
      const accelerator = acceleratorFromKeyEvent(e)
      if (!accelerator) return // modifiers only so far, or an unsupported key
      stopRecording()
      const r = await window.localwrite.setHotkey(accelerator)
      if (r.ok) {
        setHotkeyNote({ tone: 'ok', text: `Shortcut changed to ${accelerator}.` })
        adopt(await window.localwrite.getSettings())
      } else setHotkeyNote({ tone: 'error', text: r.message ?? 'Could not change the shortcut.' })
    }
    const onBlur = (): void => stopRecording()
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
    }
  }, [recording, stopRecording, adopt])

  const saveExcluded = async (): Promise<void> => {
    const list = excludedDraft.split(/\r?\n/)
    await save({ excludedApps: list })
  }

  const resetExcluded = async (): Promise<void> => {
    await save({ excludedApps: DEFAULT_EXCLUDED_APPS })
  }

  if (!settings) return <main className="p-4 text-sm text-slate-600">Loading…</main>

  const models = status?.models ?? []
  const modelInstalled = models.includes(settings.model)

  return (
    <main className="flex flex-col gap-4 bg-slate-100 p-5 text-sm">
      <header className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-base font-semibold">
          <AppMark className="size-6" />
          Veylo settings
        </h1>
        <StatusBadge status={status} />
      </header>

      {saveNote && (
        <Banner tone="error" title="Not saved">
          {saveNote.text}
        </Banner>
      )}

      <Section title="Ollama">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Ollama URL</span>
          <input
            className="field w-full"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            spellCheck={false}
          />
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={remoteDraft}
            onChange={(e) => setRemoteDraft(e.target.checked)}
          />
          <span>
            Allow a non-local Ollama URL
            <span className="block text-xs text-slate-600">
              Off by default. Your text would be sent to that machine. Only enable this for a server you
              control, and never expose Ollama to the public internet.
            </span>
          </span>
        </label>
        <div className="flex items-center gap-2">
          <button className="btn" onClick={() => void testConnection()}>
            Test connection
          </button>
          <button className="btn-primary" onClick={() => void saveUrl()}>
            Save
          </button>
          {urlNote && (
            <span
              role="status"
              className={urlNote.tone === 'error' ? 'text-red-800' : 'text-green-800'}
            >
              <span aria-hidden="true">{urlNote.tone === 'error' ? '✕ ' : '✓ '}</span>
              {urlNote.text}
            </span>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-medium">Model</span>
          <select
            className="field w-full"
            value={settings.model}
            onChange={(e) => void save({ model: e.target.value })}
          >
            {!modelInstalled && <option value={settings.model}>{settings.model} (not installed)</option>}
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        {status?.ok && !modelInstalled && (
          <Banner tone="warn" title={`Model "${settings.model}" is not installed`}>
            Pick an installed model, or run{' '}
            <code className="rounded bg-slate-100 px-1">ollama pull {settings.model}</code>.
          </Banner>
        )}
        {status && !status.ok && status.error && (
          <Banner tone="error" title="Ollama is not available">
            {status.error.message}
          </Banner>
        )}
      </Section>

      <Section title="Shortcut">
        <div className="flex items-center gap-2">
          <input
            readOnly
            aria-label="Current shortcut"
            className={`field w-56 font-mono ${recording ? 'border-blue-700 ring-2 ring-blue-200' : 'bg-slate-50'}`}
            value={recording ? 'Press the new shortcut…' : settings.hotkey}
          />
          {recording ? (
            <button className="btn" onClick={stopRecording}>
              Cancel (Esc)
            </button>
          ) : (
            <button className="btn" onClick={startRecording}>
              Change
            </button>
          )}
          <button
            className="text-xs underline"
            onClick={async () => {
              const r = await window.localwrite.setHotkey('Alt+Shift+G')
              setHotkeyNote(
                r.ok
                  ? { tone: 'ok', text: 'Shortcut reset to Alt+Shift+G.' }
                  : { tone: 'error', text: r.message ?? 'Could not reset the shortcut.' }
              )
              adopt(await window.localwrite.getSettings())
            }}
          >
            Reset
          </button>
        </div>
        {hotkeyNote && (
          <p role="status" className={hotkeyNote.tone === 'error' ? 'text-red-800' : 'text-green-800'}>
            <span aria-hidden="true">{hotkeyNote.tone === 'error' ? '✕ ' : '✓ '}</span>
            {hotkeyNote.text}
          </p>
        )}
        <p className="text-xs text-slate-600">
          Needs at least one of Ctrl, Alt, or Shift plus a letter, digit, F-key, or Space. Alt+Shift can also
          switch keyboard layouts in Windows; if that clashes, choose another shortcut.
        </p>
      </Section>

      <Section title="Behavior">
        <label className="flex items-center gap-2">
          <span className="font-medium">Default action</span>
          <select
            className="field"
            value={settings.defaultAction}
            onChange={(e) => void save({ defaultAction: e.target.value as Action })}
          >
            {ACTIONS.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABELS[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={settings.launchAtStartup}
            onChange={(e) => void save({ launchAtStartup: e.target.checked })}
          />
          <span>
            Launch Veylo when I sign in to Windows
            <span className="block text-xs text-slate-600">
              Starts quietly in the system tray. Only takes effect in the installed app, not in development.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={settings.autoCheck}
            onChange={(e) => void save({ autoCheck: e.target.checked })}
          />
          <span>
            Check while I type
            <span className="block text-xs text-slate-600">
              After you pause, Veylo reads the focused text box and offers a correction. Apply replaces
              the whole field. The shortcut still works when this is off.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={settings.paused}
            onChange={(e) => void save({ paused: e.target.checked })}
          />
          <span>
            Pause Veylo
            <span className="block text-xs text-slate-600">
              The shortcut and the live check do nothing while paused.
            </span>
          </span>
        </label>
      </Section>

      <Section title="Excluded apps">
        <p className="text-xs text-slate-600">
          Veylo never copies from these apps. One program name per line, for example{' '}
          <code className="rounded bg-slate-100 px-1">WindowsTerminal.exe</code>. Terminals are excluded by
          default because Ctrl+C can stop a running command.
        </p>
        <textarea
          aria-label="Excluded apps, one per line"
          className="field h-28 w-full resize-y font-mono text-xs"
          value={excludedDraft}
          onChange={(e) => setExcludedDraft(e.target.value)}
          onBlur={() => void saveExcluded()}
          spellCheck={false}
        />
        <div>
          <button className="text-xs underline" onClick={() => void resetExcluded()}>
            Reset to defaults
          </button>
        </div>
      </Section>

      <Section title="Privacy">
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>Your text is sent only to Ollama on this computer. There are no cloud AI calls.</li>
          <li>Veylo has no analytics or telemetry, and never logs or stores what you write.</li>
          <li>
            With “Check while I type” on, Veylo reads the focused text box on this computer while you
            write. Otherwise it reads text only when you press the shortcut. Text is replaced only when
            you press Apply.
          </li>
          <li>
            Suggestions Veylo puts on the clipboard are hidden from Windows clipboard history. The
            selection copied by the other app may still appear there if clipboard history is on.
          </li>
          <li>Results depend on the Ollama model you installed.</li>
        </ul>
      </Section>
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}