/** Electron global-shortcut strings, e.g. "Alt+Shift+G". Kept simple and always modifier + key. */
const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Super'] as const
const KEY_RE = /^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Space)$/

export function isValidAccelerator(accelerator: string): boolean {
  const parts = accelerator.split('+')
  const key = parts.pop() ?? ''
  if (!KEY_RE.test(key) || parts.length === 0) return false
  return (
    new Set(parts).size === parts.length &&
    parts.every((p) => (MODIFIERS as readonly string[]).includes(p))
  )
}

export interface KeyEventLike {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

function keyFromCode(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (/^F(?:[1-9]|1\d|2[0-4])$/.test(code)) return code
  if (code === 'Space') return 'Space'
  return null
}

/**
 * Builds an accelerator from a keydown event. Returns null while only modifiers are held, for
 * unsupported keys, or when no modifier is held (a bare key would break normal typing).
 */
export function acceleratorFromKeyEvent(e: KeyEventLike): string | null {
  const key = keyFromCode(e.code)
  if (!key) return null
  const mods: string[] = []
  if (e.ctrlKey) mods.push('Ctrl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (e.metaKey) mods.push('Super')
  return mods.length ? [...mods, key].join('+') : null
}
