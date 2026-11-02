import type { ApplyResult } from '@shared/contracts'
import {
  getSequenceNumber,
  readText,
  restore,
  snapshot,
  writeText
} from '../win32/clipboard'
import { focusWindow, getForegroundWindow, isWindowAlive } from '../win32/foreground'
import { sendCopy, sendPaste, sendSelectAll, waitForModifiersReleased } from '../win32/keyboard'
import { readFocused } from '../win32/focus-text'
import { normalizeField } from './field'
import type { Capture } from './state'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

const normalize = (s: string): string => s.replace(/\r\n/g, '\n')

async function waitForForeground(hwnd: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (getForegroundWindow()?.hwnd === hwnd) return true
    await sleep(25)
  }
  return false
}

/** Leaves the suggestion on the clipboard so the user can paste it by hand. */
async function fallbackCopy(suggestion: string, message: string): Promise<ApplyResult> {
  const copied = await writeText(suggestion)
  return {
    ok: false,
    copied,
    error: {
      code: 'PASTE_FAILED',
      message: copied ? `${message} The suggestion is copied. Paste it with Ctrl+V.` : message
    }
  }
}

/**
 * Replaces the captured selection in the original app with `suggestion`.
 *
 * The caller must hide Veylo's own windows first. Sequence: refocus the original window,
 * re-copy the selection to verify it is unchanged (unless `force`), paste the suggestion, then
 * restore the user's clipboard. The user's text is never touched if verification fails.
 */
export async function applySuggestion(opts: {
  capture: Capture
  suggestion: string
  force: boolean
}): Promise<ApplyResult> {
  const { capture, suggestion, force } = opts

  if (!isWindowAlive(capture.hwnd)) {
    return fallbackCopy(suggestion, `The original window (${capture.processName}) is no longer open.`)
  }

  await sleep(60) // let our popup finish hiding
  focusWindow(capture.hwnd)
  if (!(await waitForForeground(capture.hwnd, 1200))) {
    return fallbackCopy(suggestion, `Could not switch back to ${capture.processName}.`)
  }
  await sleep(80)
  await waitForModifiersReleased()

  // Never send keys unless the original window is still in front at this exact moment.
  const stillFocused = (): boolean => getForegroundWindow()?.hwnd === capture.hwnd
  const lostFocus = (): Promise<ApplyResult> =>
    fallbackCopy(suggestion, `${capture.processName} is no longer the active window.`)

  if (!stillFocused()) return lostFocus()

  if (capture.replaceField) {
    if (!force) {
      const current = await readFocused()
      const unchanged = !!current && normalizeField(current.text) === normalizeField(capture.text)
      if (!unchanged) {
        return {
          ok: false,
          copied: false,
          error: {
            code: 'SELECTION_CHANGED',
            message: 'The text in the field changed since it was checked.'
          }
        }
      }
    }
    if (!stillFocused()) return lostFocus()
    if (!sendSelectAll()) {
      return fallbackCopy(suggestion, `Could not select the text in ${capture.processName}.`)
    }
    await sleep(40)
    if (!stillFocused()) return lostFocus()
  }

  // Remember the user's clipboard so we can put it back afterwards.
  const snap = await snapshot()
  const before = getSequenceNumber()

  if (!capture.replaceField && !force) {
    let current: string | null = null
    if (!stillFocused()) return lostFocus()
    if (sendCopy()) {
      const deadline = Date.now() + 600
      while (Date.now() < deadline) {
        if (getSequenceNumber() !== before) {
          await sleep(30)
          current = await readText()
          break
        }
        await sleep(15)
      }
    }
    const unchanged = current !== null && normalize(current) === normalize(capture.text)
    if (!unchanged) {
      if (getSequenceNumber() !== before && snap.complete) await restore(snap)
      return {
        ok: false,
        copied: false,
        error: {
          code: 'SELECTION_CHANGED',
          message: 'The selection in the original app changed since it was captured.'
        }
      }
    }
  }

  if (!(await writeText(suggestion))) {
    if (snap.complete) await restore(snap)
    return { ok: false, copied: false, error: { code: 'PASTE_FAILED', message: 'Could not access the clipboard.' } }
  }

  if (!stillFocused()) return lostFocus() // suggestion is already on the clipboard

  if (!sendPaste()) {
    // Windows blocks input into windows running as administrator, among other cases.
    return {
      ok: false,
      copied: true,
      error: {
        code: 'PASTE_FAILED',
        message: `${capture.processName} did not accept pasted input (it may be running as administrator). The suggestion is copied. Paste it with Ctrl+V.`
      }
    }
  }

  await sleep(350) // let the target app read the clipboard before we restore it
  if (snap.complete) await restore(snap)
  return { ok: true }
}
