import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Settings } from '@shared/defaults'
import { getStatus, isLoopbackOllamaUrl } from './client'

type OllamaLaunchSettings = Pick<Settings, 'ollamaUrl' | 'allowRemoteOllama' | 'model' | 'startOllamaWithVeylo'>

const POLL_MS = 500
const STARTUP_TIMEOUT_MS = 30_000

let ensuring: Promise<boolean> | null = null

/** Windows install path for the Ollama desktop app. */
export function defaultOllamaAppPath(): string {
  const local = process.env['LOCALAPPDATA']
  if (!local) return ''
  return join(local, 'Programs', 'Ollama', 'Ollama.exe')
}

/** Resolves `ollama` on PATH (Windows `where`). */
export function findOllamaCli(): string | null {
  try {
    const out = execFileSync('where', ['ollama'], { encoding: 'utf8', windowsHide: true })
    const line = out.split(/\r?\n/).find((l) => l.trim())
    return line?.trim() ?? null
  } catch {
    return null
  }
}

function detach(child: ChildProcess): void {
  child.unref()
}

export const ollamaLaunch = {
  /**
   * Starts the local Ollama server or desktop app. Returns false when neither the CLI nor the
   * default installer path is available.
   */
  startProcess(): boolean {
    const cli = findOllamaCli()
    if (cli) {
      try {
        detach(
          spawn(cli, ['serve'], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true
          })
        )
        return true
      } catch {
        // fall through to the desktop app
      }
    }

    const appPath = defaultOllamaAppPath()
    if (appPath && existsSync(appPath)) {
      try {
        detach(spawn(appPath, [], { detached: true, stdio: 'ignore', windowsHide: true }))
        return true
      } catch {
        return false
      }
    }

    return false
  }
}

/** @internal Resets in-flight ensure for unit tests. */
export function resetOllamaEnsureForTests(): void {
  ensuring = null
}

function shouldAutoStart(s: OllamaLaunchSettings): boolean {
  return s.startOllamaWithVeylo && isLoopbackOllamaUrl(s.ollamaUrl)
}

async function waitForOllama(s: OllamaLaunchSettings, deadline: number): Promise<boolean> {
  while (Date.now() < deadline) {
    const status = await getStatus(s)
    if (status.ok) return true
    await new Promise((r) => setTimeout(r, POLL_MS))
  }
  return (await getStatus(s)).ok
}

async function doEnsure(s: OllamaLaunchSettings): Promise<boolean> {
  if (!shouldAutoStart(s)) return true

  const status = await getStatus(s)
  if (status.ok) return true

  if (!ollamaLaunch.startProcess()) return false

  return waitForOllama(s, Date.now() + STARTUP_TIMEOUT_MS)
}

/**
 * Ensures loopback Ollama is reachable when the user enabled auto-start. Concurrent callers share
 * one attempt. Does not stop Ollama when Veylo exits.
 */
export function ensureLocalOllamaRunning(s: OllamaLaunchSettings): Promise<boolean> {
  if (!shouldAutoStart(s)) return Promise.resolve(true)
  if (!ensuring) {
    ensuring = doEnsure(s).finally(() => {
      ensuring = null
    })
  }
  return ensuring
}