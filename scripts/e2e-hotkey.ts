/**
 * Live end-to-end test: built app + test window + real hotkey + real Ollama + Apply.
 * Usage: pnpm build && pnpm e2e:hotkey
 *
 * Uses only a window owned by this script (scripts/lib/test-target.ps1). Every keystroke the
 * script sends is blocked unless that window is in the foreground. The app runs with its own
 * temporary settings folder. Needs Ollama running and no other Electron/LocalWrite instance.
 * Your clipboard is overwritten during the test and restored by LocalWrite. Do not touch the
 * keyboard or mouse while it runs.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readText, writeText } from '../src/main/win32/clipboard'
import { VK, sendChord, setInputGuard } from '../src/main/win32/keyboard'
import { TestTarget } from './lib/target'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const PORT = 9333
let failures = 0

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`)
  if (!ok) failures++
}

/** Runs JS in the popup page through Electron's remote debugging port. */
async function inPopup<T>(expression: string): Promise<T | null> {
  try {
    const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()) as {
      type: string
      url: string
      webSocketDebuggerUrl: string
    }[]
    const t = targets.find((x) => x.type === 'page' && x.url.includes('popup/index.html'))
    if (!t) return null
    const ws = new WebSocket(t.webSocketDebuggerUrl)
    await new Promise((res, rej) => {
      ws.onopen = res
      ws.onerror = rej
    })
    const value = await new Promise<T>((res) => {
      ws.onmessage = (m) => res(JSON.parse(String(m.data)).result?.result?.value)
      ws.send(
        JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression } })
      )
    })
    ws.close()
    return value
  } catch {
    return null
  }
}

async function main(): Promise<void> {
  const others = execSync('tasklist /FI "IMAGENAME eq electron.exe" /NH').toString()
  if (/electron\.exe/i.test(others)) {
    console.error('An Electron process is already running (maybe a LocalWrite dev instance). Close it first.')
    process.exit(2)
  }

  const target = await TestTarget.launch('i has a apple and she go to school yesterday')
  setInputGuard(() => target.isForeground())
  const userData = mkdtempSync(join(tmpdir(), 'localwrite-userdata-'))
  let app: ChildProcess | null = null

  try {
    // Start the app hidden so it does not steal focus from the test window.
    // tsx injects NODE_OPTIONS (--import ...), which Electron rejects at startup.
    const env = { ...process.env }
    delete env.NODE_OPTIONS
    app = spawn(
      join(process.cwd(), 'node_modules/electron/dist/electron.exe'),
      [`--remote-debugging-port=${PORT}`, `--user-data-dir=${userData}`, '.', '--hidden'],
      // Pipes (not 'ignore'): Electron aborts at startup on Windows when its stdio is NUL.
      { stdio: ['ignore', 'pipe', 'pipe'], env }
    )
    app.stdout?.resume()
    app.stderr?.resume()
    app.on('exit', (code, sig) => console.log(`app exited: code=${code} signal=${sig}`))
    await sleep(4000)
    if (!target.isForeground()) throw new Error('Test window lost the foreground. No keys were sent.')

    const original = `ORIGINAL CLIPBOARD ${Date.now()}`
    await writeText(original)

    // Real hotkey: Alt+Shift+G (default). Blocked by the guard unless the test window is in front.
    if (!sendChord([VK.MENU, VK.SHIFT, 0x47])) throw new Error('Hotkey not sent (test window not in front).')

    let suggestion = ''
    let originalShown = ''
    for (let i = 0; i < 60; i++) {
      await sleep(500)
      const s = await inPopup<string>(
        `(document.querySelector('[data-testid=suggestion]')?.innerText ?? '') + '\\u0001' + (document.getElementById('original')?.value ?? '')`
      )
      if (s) {
        const [sug, orig] = s.split('\u0001')
        if (sug && !/revised text appears here/i.test(sug)) {
          suggestion = sug
          originalShown = orig
          break
        }
      }
    }
    check('popup shows the captured original', originalShown === 'i has a apple and she go to school yesterday', originalShown)
    check('popup shows a corrected suggestion', /I have an apple/i.test(suggestion), suggestion)
    const focused = await inPopup<boolean>('document.hasFocus()')
    check('popup window has focus', focused === true)

    // Press Apply. The app hides the popup, refocuses the test window, verifies, and pastes.
    const clicked = await inPopup<boolean>(
      `(() => { const b = document.querySelector('[data-testid=apply]'); if (!b || b.disabled) return false; b.click(); return true })()`
    )
    check('Apply button is available and clicked', clicked === true)
    await sleep(2500)

    const after = (await target.text()).replace(/\r\n/g, '\n')
    check('target text was replaced with the suggestion', after === suggestion.trim(), JSON.stringify(after))
    check('target window is in front again', target.isForeground())
    check('popup is hidden after apply', (await inPopup<boolean>('document.hasFocus()')) === false)
    check('clipboard restored after apply', (await readText()) === original, String(await readText()))
  } finally {
    setInputGuard(null)
    app?.kill()
    await sleep(500)
    target.close()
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
