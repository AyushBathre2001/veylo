import {
  getSequenceNumber,
  readText,
  restore,
  snapshot,
  type ClipboardSnapshot
} from '../win32/clipboard'
import { getForegroundWindow, type WindowInfo } from '../win32/foreground'
import { maskAltRelease, sendCopy, waitForModifiersReleased } from '../win32/keyboard'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export type CaptureOutcome =
  | { kind: 'text'; target: WindowInfo; text: string }
  /** Nothing was selected (or the app does not allow copying). */
  | { kind: 'empty'; target: WindowInfo | null }
  | { kind: 'excluded'; target: WindowInfo }
  /** The hotkey was pressed while a Veylo window was focused. */
  | { kind: 'self' }

export function isExcluded(processName: string, excluded: string[]): boolean {
  const name = processName.toLowerCase()
  return !!name && excluded.some((e) => e.trim().toLowerCase() === name)
}

/**
 * Copies the current selection from the foreground app without disturbing the user's clipboard.
 * Call immediately when the global hotkey fires.
 */
export async function captureSelection(opts: {
  excludedApps: string[]
  ownPid: number
  copyTimeoutMs?: number
}): Promise<CaptureOutcome> {
  const target = getForegroundWindow()
  if (!target) return { kind: 'empty', target: null }
  if (target.pid === opts.ownPid) return { kind: 'self' }
  if (isExcluded(target.processName, opts.excludedApps)) return { kind: 'excluded', target }

  maskAltRelease()
  await waitForModifiersReleased()

  const snap: ClipboardSnapshot = await snapshot()
  const before = getSequenceNumber()
  let text = ''

  // Never send Ctrl+C unless the window we identified is still in front.
  const stillTarget = getForegroundWindow()?.hwnd === target.hwnd
  if (stillTarget && sendCopy()) {
    const deadline = Date.now() + (opts.copyTimeoutMs ?? 500)
    while (Date.now() < deadline) {
      if (getSequenceNumber() !== before) {
        // Give the app a moment to finish writing all formats before reading.
        await sleep(30)
        text = (await readText()) ?? ''
        break
      }
      await sleep(15)
    }
  }

  // Put the user's clipboard back. If we could not copy it faithfully, leave it alone instead of
  // clobbering it with a partial copy.
  if (getSequenceNumber() !== before && snap.complete) await restore(snap)

  return text.trim() ? { kind: 'text', target, text } : { kind: 'empty', target }
}
