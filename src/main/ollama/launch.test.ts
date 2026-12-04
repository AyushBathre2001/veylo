import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  defaultOllamaAppPath,
  ensureLocalOllamaRunning,
  ollamaLaunch,
  resetOllamaEnsureForTests
} from './launch'

const getStatus = vi.fn()

vi.mock('./client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./client')>()
  return { ...actual, getStatus: (...args: unknown[]) => getStatus(...args) }
})

const base = {
  ollamaUrl: 'http://127.0.0.1:11434',
  allowRemoteOllama: false,
  model: 'llama3.2:3b',
  startOllamaWithVeylo: true
}

describe('ensureLocalOllamaRunning', () => {
  beforeEach(() => {
    resetOllamaEnsureForTests()
    getStatus.mockReset()
    vi.spyOn(ollamaLaunch, 'startProcess').mockReturnValue(true)
    vi.useFakeTimers()
  })

  afterEach(() => {
    resetOllamaEnsureForTests()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('does nothing when auto-start is disabled', async () => {
    const p = ensureLocalOllamaRunning({ ...base, startOllamaWithVeylo: false })
    await expect(p).resolves.toBe(true)
    expect(getStatus).not.toHaveBeenCalled()
    expect(ollamaLaunch.startProcess).not.toHaveBeenCalled()
  })

  it('does not spawn when Ollama is already up', async () => {
    getStatus.mockResolvedValue({ ok: true, models: [], modelInstalled: true })
    await expect(ensureLocalOllamaRunning(base)).resolves.toBe(true)
    expect(ollamaLaunch.startProcess).not.toHaveBeenCalled()
  })

  it('spawns once and polls until Ollama responds', async () => {
    getStatus
      .mockResolvedValueOnce({ ok: false, models: [], modelInstalled: false })
      .mockResolvedValueOnce({ ok: false, models: [], modelInstalled: false })
      .mockResolvedValue({ ok: true, models: ['m'], modelInstalled: true })

    const p = ensureLocalOllamaRunning(base)
    await vi.advanceTimersByTimeAsync(1000)
    await expect(p).resolves.toBe(true)
    expect(ollamaLaunch.startProcess).toHaveBeenCalledTimes(1)
    expect(getStatus.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('returns false when spawn is not possible', async () => {
    vi.mocked(ollamaLaunch.startProcess).mockReturnValue(false)
    getStatus.mockResolvedValue({ ok: false, models: [], modelInstalled: false })
    await expect(ensureLocalOllamaRunning(base)).resolves.toBe(false)
    expect(getStatus).toHaveBeenCalledTimes(1)
  })
})

describe('defaultOllamaAppPath', () => {
  it('points under LOCALAPPDATA', () => {
    const prev = process.env['LOCALAPPDATA']
    process.env['LOCALAPPDATA'] = 'C:\\Users\\me\\AppData\\Local'
    expect(defaultOllamaAppPath()).toBe(
      'C:\\Users\\me\\AppData\\Local\\Programs\\Ollama\\Ollama.exe'
    )
    if (prev === undefined) delete process.env['LOCALAPPDATA']
    else process.env['LOCALAPPDATA'] = prev
  })
})