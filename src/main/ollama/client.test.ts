import { afterEach, describe, expect, it, vi } from 'vitest'
import { getStatus, isLoopbackOllamaUrl, numPredictFor, resolveBaseUrl, runWrite } from './client'
import { buildMessages } from '../prompts'

const settings = {
  ollamaUrl: 'http://127.0.0.1:11434',
  allowRemoteOllama: false,
  model: 'llama3.2:3b'
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status })

afterEach(() => vi.unstubAllGlobals())

describe('isLoopbackOllamaUrl', () => {
  it('recognizes loopback hosts only', () => {
    expect(isLoopbackOllamaUrl('http://127.0.0.1:11434')).toBe(true)
    expect(isLoopbackOllamaUrl('http://localhost:11434/')).toBe(true)
    expect(isLoopbackOllamaUrl('http://192.168.0.2:11434')).toBe(false)
    expect(isLoopbackOllamaUrl('not-a-url')).toBe(false)
  })
})

describe('resolveBaseUrl', () => {
  it('accepts loopback hosts', () => {
    expect(resolveBaseUrl(settings)).toEqual({ url: 'http://127.0.0.1:11434' })
    expect(resolveBaseUrl({ ...settings, ollamaUrl: 'http://localhost:11434/' })).toEqual({
      url: 'http://localhost:11434'
    })
  })
  it('blocks remote hosts unless allowed', () => {
    const url = { ...settings, ollamaUrl: 'http://192.168.1.5:11434' }
    expect(resolveBaseUrl(url)).toHaveProperty('error')
    expect(resolveBaseUrl({ ...url, allowRemoteOllama: true })).toHaveProperty('url')
  })
  it('rejects invalid and non-http urls', () => {
    expect(resolveBaseUrl({ ...settings, ollamaUrl: 'nope' })).toHaveProperty('error')
    expect(resolveBaseUrl({ ...settings, ollamaUrl: 'file:///etc' })).toHaveProperty('error')
  })
})

describe('prompts', () => {
  it('wraps user text in <text> tags and uses a distinct system prompt per action', () => {
    const c = buildMessages('correct', 'hi')
    const r = buildMessages('professional', 'hi')
    expect(c[1].content.startsWith('<text>\nhi\n</text>')).toBe(true)
    expect(c[0].content).not.toBe(r[0].content)
  })
})

describe('numPredictFor', () => {
  it('is bounded', () => {
    expect(numPredictFor(1)).toBe(256)
    expect(numPredictFor(100000)).toBe(4096)
  })
})

describe('runWrite', () => {
  it('returns sanitized text on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ message: { content: 'I have an apple.' } })))
    const r = await runWrite({ action: 'correct', text: 'i has a apple', settings })
    expect(r).toMatchObject({ ok: true, text: 'I have an apple.' })
  })
  it('rejects empty and too-long input without calling Ollama', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await runWrite({ action: 'correct', text: '  \n', settings })).toMatchObject({
      error: { code: 'INPUT_EMPTY' }
    })
    expect(await runWrite({ action: 'correct', text: 'a'.repeat(8001), settings })).toMatchObject({
      error: { code: 'INPUT_TOO_LONG' }
    })
    expect(f).not.toHaveBeenCalled()
  })
  it('maps connection failure to OLLAMA_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    expect(await runWrite({ action: 'professional', text: 'hi', settings })).toMatchObject({
      error: { code: 'OLLAMA_UNAVAILABLE' }
    })
  })
  it('maps 404 to MODEL_MISSING', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'model not found' }, 404)))
    expect(await runWrite({ action: 'professional', text: 'hi', settings })).toMatchObject({
      error: { code: 'MODEL_MISSING' }
    })
  })
  it('maps an empty model reply to EMPTY_RESPONSE', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ message: { content: '' } })))
    expect(await runWrite({ action: 'professional', text: 'hi', settings })).toMatchObject({
      error: { code: 'EMPTY_RESPONSE' }
    })
  })
  it('maps a missing message to MALFORMED_RESPONSE', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({})))
    expect(await runWrite({ action: 'professional', text: 'hi', settings })).toMatchObject({
      error: { code: 'MALFORMED_RESPONSE' }
    })
  })
  it('reports CANCELLED when the caller aborts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: RequestInit) =>
        new Promise((_res, rej) => {
          init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
        })
      )
    )
    const c = new AbortController()
    const p = runWrite({ action: 'correct', text: 'hi', settings, signal: c.signal })
    c.abort()
    expect(await p).toMatchObject({ error: { code: 'CANCELLED' } })
  })
  it('reports TIMEOUT when the model is too slow', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: RequestInit) =>
        new Promise((_res, rej) => {
          init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
        })
      )
    )
    expect(
      await runWrite({ action: 'correct', text: 'hi', settings, timeoutMs: 20 })
    ).toMatchObject({ error: { code: 'TIMEOUT' } })
  })
})

describe('getStatus', () => {
  it('lists models and detects whether the configured one is installed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () =>
        json({ models: [{ name: 'llama3.2:3b' }, { name: 'bge-m3:latest' }] })
      )
    )
    expect(await getStatus(settings)).toMatchObject({ ok: true, modelInstalled: true })
    expect(await getStatus({ ...settings, model: 'qwen2.5:3b' })).toMatchObject({
      ok: true,
      modelInstalled: false
    })
    expect(await getStatus({ ...settings, model: 'bge-m3' })).toMatchObject({ modelInstalled: true })
  })
  it('reports unreachable Ollama', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    expect(await getStatus(settings)).toMatchObject({
      ok: false,
      error: { code: 'OLLAMA_UNAVAILABLE' }
    })
  })
})
