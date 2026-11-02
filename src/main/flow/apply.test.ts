import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  seq: 0,
  clip: 'USER CLIPBOARD',
  selection: 'i has a apple',
  fgHwnd: 7,
  alive: true,
  refuseFocus: false,
  pasteOk: true,
  copyWorks: true,
  pasted: [] as string[],
  copies: 0,
  restores: 0,
  loseFocusAfterClipboardSnapshot: false,
  loseFocusAfterWrite: false
}))

vi.mock('../win32/clipboard', () => ({
  getSequenceNumber: () => h.seq,
  readText: async () => h.clip,
  snapshot: async () => {
    if (h.loseFocusAfterClipboardSnapshot) h.fgHwnd = 7
    return { formats: [], complete: true }
  },
  restore: async () => {
    h.restores++
    h.clip = 'USER CLIPBOARD'
    h.seq++
  },
  writeText: async (t: string) => {
    h.clip = t
    h.seq++
    if (h.loseFocusAfterWrite) h.fgHwnd = 7
    return true
  }
}))
vi.mock('../win32/foreground', () => ({
  getForegroundWindow: () => ({ hwnd: h.fgHwnd, pid: 1, processName: 'app.exe' }),
  isWindowAlive: () => h.alive,
  focusWindow: (hwnd: number) => {
    if (!h.refuseFocus) h.fgHwnd = hwnd
    return !h.refuseFocus
  }
}))
vi.mock('../win32/keyboard', () => ({
  waitForModifiersReleased: async () => true,
  sendCopy: () => {
    h.copies++
    if (h.copyWorks) {
      h.clip = h.selection
      h.seq++
    }
    return true
  },
  sendPaste: () => {
    if (h.pasteOk) h.pasted.push(h.clip)
    return h.pasteOk
  }
}))

import { applySuggestion } from './apply'

const capture = { hwnd: 42, processName: 'slack.exe', text: 'i has a apple' }

beforeEach(() => {
  Object.assign(h, {
    seq: 0,
    clip: 'USER CLIPBOARD',
    selection: 'i has a apple',
    fgHwnd: 7,
    alive: true,
    refuseFocus: false,
    pasteOk: true,
    copyWorks: true,
    pasted: [],
    copies: 0,
    restores: 0,
    loseFocusAfterClipboardSnapshot: false,
    loseFocusAfterWrite: false
  })
})

describe('applySuggestion', () => {
  it('pastes the suggestion and restores the user clipboard', async () => {
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toEqual({ ok: true })
    expect(h.pasted).toEqual(['I have an apple.'])
    expect(h.clip).toBe('USER CLIPBOARD')
  })

  it('does not paste when the selection changed, and restores the clipboard', async () => {
    h.selection = 'something else the user selected'
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toMatchObject({ ok: false, copied: false, error: { code: 'SELECTION_CHANGED' } })
    expect(h.pasted).toEqual([])
    expect(h.clip).toBe('USER CLIPBOARD')
  })

  it('treats a vanished selection (nothing copied) as changed', async () => {
    h.copyWorks = false
    const r = await applySuggestion({ capture, suggestion: 'x', force: false })
    expect(r).toMatchObject({ ok: false, error: { code: 'SELECTION_CHANGED' } })
    expect(h.pasted).toEqual([])
  })

  it('ignores CRLF vs LF differences when comparing the selection', async () => {
    h.selection = 'line one\r\nline two'
    const r = await applySuggestion({
      capture: { ...capture, text: 'line one\nline two' },
      suggestion: 'Line one\nLine two',
      force: false
    })
    expect(r.ok).toBe(true)
  })

  it('force skips the selection check', async () => {
    h.selection = 'something else'
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: true })
    expect(r.ok).toBe(true)
    expect(h.copies).toBe(0)
    expect(h.pasted).toEqual(['I have an apple.'])
  })

  it('falls back to copy when the original window is gone', async () => {
    h.alive = false
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toMatchObject({ ok: false, copied: true, error: { code: 'PASTE_FAILED' } })
    expect(h.pasted).toEqual([])
    expect(h.clip).toBe('I have an apple.')
  })

  it('falls back to copy when focus cannot be restored', async () => {
    h.refuseFocus = true
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toMatchObject({ ok: false, copied: true, error: { code: 'PASTE_FAILED' } })
    expect(h.pasted).toEqual([])
    expect(h.copies).toBe(0) // never sent Ctrl+C into the wrong window
  })

  it('never sends keys if another window took focus before the check', async () => {
    h.loseFocusAfterClipboardSnapshot = true
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toMatchObject({ ok: false, copied: true, error: { code: 'PASTE_FAILED' } })
    expect(h.copies).toBe(0)
    expect(h.pasted).toEqual([])
  })

  it('never pastes if focus is lost between writing the clipboard and pasting', async () => {
    h.loseFocusAfterWrite = true
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toMatchObject({ ok: false, copied: true, error: { code: 'PASTE_FAILED' } })
    expect(h.pasted).toEqual([])
    expect(h.clip).toBe('I have an apple.')
  })

  it('leaves the suggestion copied when paste input is blocked', async () => {
    h.pasteOk = false
    const r = await applySuggestion({ capture, suggestion: 'I have an apple.', force: false })
    expect(r).toMatchObject({ ok: false, copied: true, error: { code: 'PASTE_FAILED' } })
    expect(h.clip).toBe('I have an apple.')
  })
})
