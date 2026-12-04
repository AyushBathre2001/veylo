import type { Action, Settings } from '@shared/defaults'
import type { AppError, OllamaStatus, WriteResult } from '@shared/contracts'
import { MAX_INPUT_CHARS, OLLAMA_TIMEOUT_MS } from '@shared/limits'
import { buildMessages } from '../prompts'
import { sanitizeOutput } from '../sanitize'

type OllamaSettings = Pick<Settings, 'ollamaUrl' | 'allowRemoteOllama' | 'model'>

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1'])

/** True when the configured URL points at Ollama on this machine (not a remote host). */
export function isLoopbackOllamaUrl(ollamaUrl: string): boolean {
  try {
    return LOOPBACK_HOSTS.has(new URL(ollamaUrl).hostname)
  } catch {
    return false
  }
}

function err(code: AppError['code'], message: string): { ok: false; error: AppError } {
  return { ok: false, error: { code, message } }
}

/** Returns a normalized base URL, or an error message if the URL is unusable. */
export function resolveBaseUrl(s: OllamaSettings): { url: string } | { error: AppError } {
  let parsed: URL
  try {
    parsed = new URL(s.ollamaUrl)
  } catch {
    return { error: { code: 'OLLAMA_UNAVAILABLE', message: 'The Ollama URL is not valid.' } }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: { code: 'OLLAMA_UNAVAILABLE', message: 'The Ollama URL must be http or https.' } }
  }
  if (!s.allowRemoteOllama && !LOOPBACK_HOSTS.has(parsed.hostname)) {
    return {
      error: {
        code: 'OLLAMA_UNAVAILABLE',
        message: 'Remote Ollama URLs are blocked. Use 127.0.0.1, or enable remote Ollama in settings.'
      }
    }
  }
  return { url: parsed.origin }
}

const UNAVAILABLE = 'Cannot reach Ollama. Make sure Ollama is installed and running.'

export async function getStatus(s: OllamaSettings): Promise<OllamaStatus> {
  const base = resolveBaseUrl(s)
  if ('error' in base) return { ok: false, models: [], modelInstalled: false, error: base.error }
  try {
    const res = await fetch(`${base.url}/api/tags`, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) {
      return {
        ok: false,
        models: [],
        modelInstalled: false,
        error: { code: 'OLLAMA_UNAVAILABLE', message: `Ollama responded with status ${res.status}.` }
      }
    }
    const data = (await res.json()) as { models?: { name?: string }[] }
    const models = (data.models ?? []).map((m) => m.name).filter((n): n is string => !!n)
    return { ok: true, models, modelInstalled: modelMatches(models, s.model) }
  } catch {
    return {
      ok: false,
      models: [],
      modelInstalled: false,
      error: { code: 'OLLAMA_UNAVAILABLE', message: UNAVAILABLE }
    }
  }
}

function modelMatches(models: string[], wanted: string): boolean {
  if (!wanted) return false
  return models.some((m) => m === wanted || (!wanted.includes(':') && m === `${wanted}:latest`))
}

/** Scale the output-token cap with input size, with sane bounds. */
export function numPredictFor(inputChars: number): number {
  return Math.min(4096, Math.max(256, Math.ceil(inputChars / 2) + 128))
}

export interface WriteArgs {
  action: Action
  text: string
  settings: OllamaSettings
  /** Aborts the request; reported as CANCELLED. */
  signal?: AbortSignal
  timeoutMs?: number
}

export async function runWrite(args: WriteArgs): Promise<WriteResult> {
  const { action, text, settings, signal, timeoutMs = OLLAMA_TIMEOUT_MS } = args

  if (!text.trim()) return err('INPUT_EMPTY', 'Enter some text first.')
  if (text.length > MAX_INPUT_CHARS) {
    return err('INPUT_TOO_LONG', `Text is too long (limit ${MAX_INPUT_CHARS} characters).`)
  }
  const base = resolveBaseUrl(settings)
  if ('error' in base) return { ok: false, error: base.error }

  const timeout = AbortSignal.timeout(timeoutMs)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  const started = Date.now()

  try {
    const res = await fetch(`${base.url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: settings.model,
        messages: buildMessages(action, text),
        stream: false,
        options: { temperature: 0.2, num_ctx: 4096, num_predict: numPredictFor(text.length) }
      }),
      signal: combined
    })

    if (res.status === 404) {
      return err(
        'MODEL_MISSING',
        `Model "${settings.model}" is not installed. Run: ollama pull ${settings.model}`
      )
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      if (/not found/i.test(body)) {
        return err(
          'MODEL_MISSING',
          `Model "${settings.model}" is not installed. Run: ollama pull ${settings.model}`
        )
      }
      return err('MALFORMED_RESPONSE', `Ollama returned an error (status ${res.status}).`)
    }

    const data = (await res.json()) as { message?: { content?: string } }
    const raw = data.message?.content
    if (typeof raw !== 'string') {
      return err('MALFORMED_RESPONSE', 'Ollama returned an unexpected response.')
    }
    const cleaned = sanitizeOutput(raw, text)
    if (!cleaned.ok) return cleaned
    return { ok: true, text: cleaned.text, model: settings.model, durationMs: Date.now() - started }
  } catch (e) {
    if (signal?.aborted) return err('CANCELLED', 'Cancelled.')
    if (timeout.aborted) {
      return err(
        'TIMEOUT',
        `The model took longer than ${Math.round(timeoutMs / 1000)} seconds. It may still be loading. Try again.`
      )
    }
    if (e instanceof Error && e.name === 'AbortError') return err('CANCELLED', 'Cancelled.')
    return err('OLLAMA_UNAVAILABLE', UNAVAILABLE)
  }
}
