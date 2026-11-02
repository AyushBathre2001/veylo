/**
 * Live integration test of the Win32 capture and apply layer.
 * Usage: pnpm smoke:win32
 *
 * Opens a small test window owned by this script (scripts/lib/test-target.ps1) and never touches
 * any other window: keys are only sent while that window is in the foreground. Your clipboard is
 * overwritten during the test and restored by LocalWrite's own logic (which is part of what is
 * tested). Do not touch the keyboard or mouse while it runs.
 */
import { applySuggestion } from '../src/main/flow/apply'
import { captureSelection } from '../src/main/flow/capture'
import { readText, writeText } from '../src/main/win32/clipboard'
import { VK, sendChord, setInputGuard } from '../src/main/win32/keyboard'
import { TestTarget } from './lib/target'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
let failures = 0

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`)
  if (!ok) failures++
}

async function main(): Promise<void> {
  const target = await TestTarget.launch('i has a apple')
  // Every keystroke is blocked unless the test window is in front at that moment.
  setInputGuard(() => target.isForeground())
  const original = `ORIGINAL CLIPBOARD ${Date.now()}`
  const opts = { excludedApps: [], ownPid: process.pid }

  try {
    await writeText(original)
    target.assertForeground()

    // --- capture ---
    const t0 = Date.now()
    const sel = await captureSelection(opts)
    const ms = Date.now() - t0
    check('captures the selected text', sel.kind === 'text' && sel.text === 'i has a apple', JSON.stringify(sel))
    check(
      'identifies the target app',
      sel.kind === 'text' && sel.target.processName.toLowerCase() === TestTarget.EXE_NAME
    )
    check('clipboard restored after capture', (await readText()) === original, String(await readText()))
    console.log(`      capture took ${ms} ms`)

    const excluded = await captureSelection({ ...opts, excludedApps: [TestTarget.EXE_NAME.toUpperCase()] })
    check('excluded app is skipped', excluded.kind === 'excluded')
    check('clipboard untouched when excluded', (await readText()) === original)

    // --- apply: success ---
    if (sel.kind !== 'text') throw new Error('cannot continue without a capture')
    const capture = { hwnd: sel.target.hwnd, processName: sel.target.processName, text: sel.text }
    const applied = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    check('apply reports success', applied.ok, JSON.stringify(applied))
    check('apply replaced the selection', (await target.text()) === 'I have an apple.', await target.text())
    check('clipboard restored after apply', (await readText()) === original, String(await readText()))

    // --- apply: selection changed since capture ---
    target.assertForeground()
    sendChord([VK.CONTROL, VK.A])
    await sleep(300)
    const sel2 = await captureSelection(opts)
    check('re-captures the new text', sel2.kind === 'text' && sel2.text === 'I have an apple.', JSON.stringify(sel2))
    if (sel2.kind !== 'text') throw new Error('cannot continue without a capture')
    const capture2 = { hwnd: sel2.target.hwnd, processName: sel2.target.processName, text: sel2.text }

    target.assertForeground()
    sendChord([0x27]) // Right arrow: collapses the selection, so it no longer matches
    await sleep(300)
    const blocked = await applySuggestion({ capture: capture2, suggestion: 'SHOULD NOT BE PASTED', force: false })
    check(
      'apply refuses when the selection changed',
      !blocked.ok && blocked.error.code === 'SELECTION_CHANGED',
      JSON.stringify(blocked)
    )
    check('text untouched after refusal', (await target.text()) === 'I have an apple.', await target.text())
    check('clipboard restored after refusal', (await readText()) === original, String(await readText()))

    // --- apply: user chooses "Apply anyway" ---
    const forced = await applySuggestion({ capture: capture2, suggestion: '!', force: true })
    check('forced apply succeeds', forced.ok, JSON.stringify(forced))
    check('forced apply inserted at the caret', (await target.text()).includes('!'), await target.text())

    // --- empty selection ---
    target.assertForeground()
    sendChord([VK.CONTROL, VK.A])
    await sleep(200)
    sendChord([0x27])
    await sleep(300)
    const none = await captureSelection(opts)
    check('empty selection is reported as empty', none.kind === 'empty', JSON.stringify(none))
    check('clipboard untouched when nothing selected', (await readText()) === original)
  } finally {
    setInputGuard(null)
    target.close()
  }

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
  process.exit(failures ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
