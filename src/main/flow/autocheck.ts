import { runWrite } from '../ollama/client'
import { getSettings } from '../settings'
import { readFocused, stopFocusReader, type FocusedField } from '../win32/focus-text'
import { getForegroundWindow, getWindowBounds } from '../win32/foreground'
import { isExcluded } from './capture'
import { decideAutoCheck, normalizeField, type AutoTrack } from './field'
import { setCapture } from './state'
import { hidePopup, isAutoPopupVisible, showPopup } from '../windows/popup'

const POLL_MS = 300

let stopped = true
let suspended = 0
let timer: NodeJS.Timeout | null = null
let track: AutoTrack | null = null
let request: AbortController | null = null
let checking = false

export function suspendAutoCheck(on: boolean): void {
  suspended += on ? 1 : -1
  if (suspended < 0) suspended = 0
}

export function startAutoCheck(): void {
  if (!stopped) return
  stopped = false
  void tick()
}

export function stopAutoCheck(): void {
  stopped = true
  if (timer) clearTimeout(timer)
  timer = null
  request?.abort()
  request = null
  track = null
  stopFocusReader()
}

async function step(): Promise<void> {
  const settings = getSettings()
  if (settings.paused || !settings.autoCheck || suspended > 0) {
    request?.abort()
    track = null
    if (isAutoPopupVisible()) hidePopup()
    return
  }

  const fg = getForegroundWindow()
  const ownWindow = !fg || fg.pid === process.pid
  if (ownWindow || (fg && isExcluded(fg.processName, settings.excludedApps))) {
    // Leave the card up while Veylo itself is focused, so Apply can be clicked.
    if (!ownWindow && isAutoPopupVisible()) hidePopup()
    if (!ownWindow) track = null
    return
  }

  const field = await readFocused()
  if (stopped || suspended > 0 || !field) return
  const decision = decideAutoCheck(track, field.text, Date.now())
  track = decision.track
  if (decision.decision === 'reset') {
    request?.abort()
    if (isAutoPopupVisible()) hidePopup()
    return
  }
  if (decision.decision !== 'check' || !decision.track || !field || checking) return

  const text = decision.track.text
  const hwnd = fg.hwnd
  const processName = fg.processName
  const fieldBox = field
  request?.abort()
  const controller = new AbortController()
  request = controller
  checking = true
  try {
    const result = await runWrite({ action: 'correct', text, settings, signal: controller.signal })
    if (controller.signal.aborted || stopped) return
    if (!result.ok || normalizeField(result.text) === text) {
      if (isAutoPopupVisible()) hidePopup()
      return
    }
    const again = await readFocused()
    const still = getForegroundWindow()
    if (!again || normalizeField(again.text) !== text || still?.hwnd !== hwnd) return
    const host = getWindowBounds(hwnd) ?? {
      x: fieldBox.x,
      y: fieldBox.y,
      width: Math.max(fieldBox.width, 1),
      height: Math.max(fieldBox.height, 1)
    }
    setCapture({ hwnd, processName, text, replaceField: true })
    showPopup(
      {
        text,
        action: 'correct',
        targetName: processName,
        canApply: true,
        replaceField: true,
        presentation: 'chip',
        suggestion: { text: result.text, model: result.model, durationMs: result.durationMs }
      },
      { activate: false, host }
    )
  } finally {
    if (request === controller) request = null
    checking = false
  }
}

async function tick(): Promise<void> {
  if (stopped) return
  try {
    await step()
  } catch {
    // Never log the field text. A failed read just waits for the next tick.
  }
  if (!stopped) timer = setTimeout(() => void tick(), POLL_MS)
}
