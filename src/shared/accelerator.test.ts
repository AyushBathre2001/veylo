import { describe, expect, it } from 'vitest'
import { acceleratorFromKeyEvent, isValidAccelerator } from './accelerator'

const ev = (code: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods
})

describe('isValidAccelerator', () => {
  it('accepts modifier + key combinations', () => {
    for (const a of ['Alt+Shift+G', 'Ctrl+Alt+1', 'Ctrl+Shift+F12', 'Super+Space', 'Ctrl+Alt+Shift+Z'])
      expect(isValidAccelerator(a), a).toBe(true)
  })
  it('rejects bare keys, unknown parts, duplicates, and odd keys', () => {
    for (const a of ['G', 'Shift', 'Alt+', 'Alt+g', 'Ctrl+Ctrl+G', 'Cmd+G', 'Alt+F25', 'Ctrl+Enter', '', 'Alt+GG'])
      expect(isValidAccelerator(a), a).toBe(false)
  })
})

describe('acceleratorFromKeyEvent', () => {
  it('builds an accelerator in canonical modifier order', () => {
    expect(acceleratorFromKeyEvent(ev('KeyG', { shiftKey: true, altKey: true }))).toBe('Alt+Shift+G')
    expect(acceleratorFromKeyEvent(ev('Digit5', { ctrlKey: true }))).toBe('Ctrl+5')
    expect(acceleratorFromKeyEvent(ev('F9', { ctrlKey: true, metaKey: true }))).toBe('Ctrl+Super+F9')
    expect(acceleratorFromKeyEvent(ev('Space', { altKey: true }))).toBe('Alt+Space')
  })
  it('returns null for bare keys, modifier-only presses, and unsupported keys', () => {
    expect(acceleratorFromKeyEvent(ev('KeyG'))).toBeNull()
    expect(acceleratorFromKeyEvent(ev('ShiftLeft', { shiftKey: true }))).toBeNull()
    expect(acceleratorFromKeyEvent(ev('Enter', { ctrlKey: true }))).toBeNull()
  })
  it('always produces something isValidAccelerator accepts', () => {
    const a = acceleratorFromKeyEvent(ev('KeyK', { ctrlKey: true, altKey: true, shiftKey: true, metaKey: true }))
    expect(a && isValidAccelerator(a)).toBe(true)
  })
})
