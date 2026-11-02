/**
 * Live end-to-end test of the settings window and settings IPC. Sends NO keystrokes and touches
 * no other window: it drives LocalWrite's own pages through Electron's remote debugging port.
 * Usage: pnpm build && pnpm e2e:settings
 * Uses a temporary settings folder. Needs no Ollama (it only checks the offline/online states).
 */
import { spawn, execSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const PORT = 9334
let failures = 0

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`)
  if (!ok) failures++
}

/** Evaluates (awaiting promises) in the page whose URL contains `page`. */
async function evalIn<T>(page: string, expression: string): Promise<T | null> {
  try {
    const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()) as {
      type: string
      url: string
      webSocketDebuggerUrl: string
    }[]
    const t = targets.find((x) => x.type === 'page' && x.url.includes(page))
    if (!t) return null
    const ws = new WebSocket(t.webSocketDebuggerUrl)
    await new Promise((res, rej) => {
      ws.onopen = res
      ws.onerror = rej
    })
    const value = await new Promise<T>((res) => {
      ws.onmessage = (m) => res(JSON.parse(String(m.data)).result?.result?.value)
      ws.send(
        JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: { returnByValue: true, awaitPromise: true, expression }
        })
      )
    })
    ws.close()
    return value
  } catch {
    return null
  }
}

function launch(userData: string): ChildProcess {
  // tsx injects NODE_OPTIONS (--import ...), which Electron rejects at startup.
  const env = { ...process.env }
  delete env.NODE_OPTIONS
  const p = spawn(
    join(process.cwd(), 'node_modules/electron/dist/electron.exe'),
    [`--remote-debugging-port=${PORT}`, `--user-data-dir=${userData}`, '.', '--hidden'],
    // Pipes (not 'ignore'): Electron aborts at startup on Windows when its stdio is NUL.
    { stdio: ['ignore', 'pipe', 'pipe'], env }
  )
  p.stdout?.resume()
  p.stderr?.resume()
  return p
}

async function main(): Promise<void> {
  if (/electron\.exe/i.test(execSync('tasklist /FI "IMAGENAME eq electron.exe" /NH').toString())) {
    console.error('An Electron process is already running. Close it first.')
    process.exit(2)
  }
  const userData = mkdtempSync(join(tmpdir(), 'localwrite-userdata-'))
  const settingsFile = join(userData, 'settings.json')
  let app = launch(userData)

  try {
    await sleep(4000)

    // Open the settings window the same way the writer's "Settings" link does.
    await evalIn('popup/index.html', 'window.localwrite.openSettings()')
    await sleep(1500)
    const text = await evalIn<string>('settings/index.html', 'document.body.innerText')
    check('settings window opens', !!text && /Veylo settings/.test(text), String(text).slice(0, 80))
    for (const heading of ['Ollama', 'Shortcut', 'Behavior', 'Excluded apps', 'Privacy']) {
      check(`shows the "${heading}" section`, !!text && text.includes(heading))
    }
    check('shows the default shortcut', !!text && (await evalIn<string>('settings/index.html', `document.querySelector('[aria-label="Current shortcut"]').value`)) === 'Alt+Shift+G')
    check('lists the default excluded apps', !!text && /WindowsTerminal\.exe/.test(await evalIn<string>('settings/index.html', `document.querySelector('textarea').value`) ?? ''))

    // Settings IPC.
    const api = 'window.localwrite'
    const paused = await evalIn<{ ok: boolean; settings: { paused: boolean } }>('settings/index.html', `${api}.updateSettings({ paused: true })`)
    check('pause can be turned on', paused?.ok === true && paused.settings.paused === true, JSON.stringify(paused))

    const badUrl = await evalIn<{ ok: boolean; message?: string; settings: { ollamaUrl: string } }>('settings/index.html', `${api}.updateSettings({ ollamaUrl: 'not a url' })`)
    check('invalid Ollama URL is rejected and the old value kept', badUrl?.ok === false && badUrl.settings.ollamaUrl === 'http://127.0.0.1:11434', JSON.stringify(badUrl))

    const apps = await evalIn<{ settings: { excludedApps: string[] } }>('settings/index.html', `${api}.updateSettings({ excludedApps: [' Slack.exe ', '', 'slack.EXE', 'chrome.exe'] })`)
    check('excluded apps are trimmed and de-duplicated', JSON.stringify(apps?.settings.excludedApps) === JSON.stringify(['Slack.exe', 'chrome.exe']), JSON.stringify(apps))

    const smuggled = await evalIn<{ ok: boolean; settings: { hotkey: string } }>('settings/index.html', `${api}.updateSettings({ hotkey: 'Ctrl+Alt+F1' })`)
    check('hotkey cannot be changed through the generic settings call', smuggled?.settings.hotkey === 'Alt+Shift+G', JSON.stringify(smuggled))

    const badKey = await evalIn<{ ok: boolean }>('settings/index.html', `${api}.setHotkey('G')`)
    check('a shortcut without a modifier is rejected', badKey?.ok === false)

    const goodKey = await evalIn<{ ok: boolean }>('settings/index.html', `${api}.setHotkey('Ctrl+Alt+F11')`)
    check('a valid shortcut can be set', goodKey?.ok === true, JSON.stringify(goodKey))

    const testOffline = await evalIn<{ ok: boolean }>('settings/index.html', `${api}.testOllama('http://127.0.0.1:1', false)`)
    check('connection test reports an unreachable Ollama', testOffline?.ok === false)
    const testRemote = await evalIn<{ ok: boolean; error?: { message: string } }>('settings/index.html', `${api}.testOllama('http://192.168.1.50:11434', false)`)
    check('remote Ollama URL is blocked unless allowed', testRemote?.ok === false && /Remote Ollama URLs are blocked/.test(testRemote.error?.message ?? ''), JSON.stringify(testRemote))

    // Persistence: restart and confirm everything was saved.
    check('settings file was written', existsSync(settingsFile))
    app.kill()
    await sleep(1500)
    app = launch(userData)
    await sleep(4000)
    const after = await evalIn<{ hotkey: string; paused: boolean; excludedApps: string[] }>('popup/index.html', 'window.localwrite.getSettings()')
    check('hotkey persists across restart', after?.hotkey === 'Ctrl+Alt+F11', JSON.stringify(after))
    check('pause persists across restart', after?.paused === true)
    check('excluded apps persist across restart', JSON.stringify(after?.excludedApps) === JSON.stringify(['Slack.exe', 'chrome.exe']))

    // A corrupt value in one field must not reset the others.
    app.kill()
    await sleep(1500)
    const saved = JSON.parse(readFileSync(settingsFile, 'utf8'))
    saved.hotkey = 'garbage'
    saved.model = 'qwen2.5:3b'
    const { writeFileSync } = await import('node:fs')
    writeFileSync(settingsFile, JSON.stringify(saved))
    app = launch(userData)
    await sleep(4000)
    const healed = await evalIn<{ hotkey: string; model: string; paused: boolean }>('popup/index.html', 'window.localwrite.getSettings()')
    check('a bad field falls back to its default', healed?.hotkey === 'Alt+Shift+G', JSON.stringify(healed))
    check('other fields survive a bad field', healed?.model === 'qwen2.5:3b' && healed?.paused === true, JSON.stringify(healed))
  } finally {
    app.kill()
    await sleep(800)
    try {
      rmSync(userData, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
  process.exit(failures ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
