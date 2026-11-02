import { api } from './api'

export const VK = {
  SHIFT: 0x10,
  CONTROL: 0x11,
  MENU: 0x12, // Alt
  LWIN: 0x5b,
  RWIN: 0x5c,
  A: 0x41,
  C: 0x43,
  V: 0x56,
  /** Unassigned virtual key, used to stop a lone Alt release from opening the target's menu bar. */
  UNASSIGNED: 0xe8
} as const

const INPUT_KEYBOARD = 1
const KEYEVENTF_KEYUP = 0x0002
const MODIFIERS = [VK.SHIFT, VK.CONTROL, VK.MENU, VK.LWIN, VK.RWIN]

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export function isKeyDown(vk: number): boolean {
  return (api.GetAsyncKeyState(vk) & 0x8000) !== 0
}

export function anyModifierDown(): boolean {
  return MODIFIERS.some(isKeyDown)
}

function keyInput(vk: number, up: boolean): object {
  return {
    type: INPUT_KEYBOARD,
    u: { ki: { wVk: vk, wScan: 0, dwFlags: up ? KEYEVENTF_KEYUP : 0, time: 0, dwExtraInfo: 0 } }
  }
}

let inputGuard: (() => boolean) | null = null

/**
 * Installs a check that runs before every synthetic keystroke; when it returns false the keys
 * are not sent. Automated tests use this so keys can only ever reach their own test window.
 */
export function setInputGuard(guard: (() => boolean) | null): void {
  inputGuard = guard
}

/** Presses the keys in order, then releases them in reverse, in one atomic SendInput call. */
export function sendChord(keys: number[]): boolean {
  if (inputGuard && !inputGuard()) return false
  const inputs = [
    ...keys.map((k) => keyInput(k, false)),
    ...[...keys].reverse().map((k) => keyInput(k, true))
  ]
  const sent = api.SendInput(inputs.length, inputs, 40)
  return sent === inputs.length
}

export const sendCopy = (): boolean => sendChord([VK.CONTROL, VK.C])
export const sendPaste = (): boolean => sendChord([VK.CONTROL, VK.V])
export const sendSelectAll = (): boolean => sendChord([VK.CONTROL, VK.A])

/**
 * Call right after a global hotkey fires. If Alt is still held, taps an unassigned key so the
 * target app treats Alt as "used" and does not activate its menu bar on release.
 */
export function maskAltRelease(): void {
  if (isKeyDown(VK.MENU)) sendChord([VK.UNASSIGNED])
}

/** Waits until all modifier keys are released, so synthetic Ctrl+C is not seen as Alt+Shift+Ctrl+C. */
export async function waitForModifiersReleased(timeoutMs = 1500): Promise<boolean> {
  const start = Date.now()
  while (anyModifierDown()) {
    if (Date.now() - start > timeoutMs) return false
    await sleep(15)
  }
  return true
}
