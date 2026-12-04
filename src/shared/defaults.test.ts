import { describe, expect, it } from 'vitest'
import {
  DEFAULT_EXCLUDED_APPS,
  SettingsSchema,
  normalizeExcludedApps,
  parseSettingsLenient,
  parseSettingsPatch
} from './defaults'

describe('normalizeExcludedApps', () => {
  it('trims, drops blanks, and dedupes case-insensitively keeping the first spelling', () => {
    expect(normalizeExcludedApps([' Slack.exe ', '', 'slack.EXE', 'chrome.exe', '  '])).toEqual([
      'Slack.exe',
      'chrome.exe'
    ])
  })
})

describe('SettingsSchema', () => {
  it('fills defaults', () => {
    const s = SettingsSchema.parse({})
    expect(s.hotkey).toBe('Alt+Shift+G')
    expect(s.excludedApps).toEqual(DEFAULT_EXCLUDED_APPS)
    expect(s.allowRemoteOllama).toBe(false)
    expect(s.defaultAction).toBe('correct')
    expect(s.startOllamaWithVeylo).toBe(true)
  })
  it('rejects bad URLs and hotkeys', () => {
    expect(SettingsSchema.safeParse({ ollamaUrl: 'not a url' }).success).toBe(false)
    expect(SettingsSchema.safeParse({ ollamaUrl: 'file:///x' }).success).toBe(false)
    expect(SettingsSchema.safeParse({ hotkey: 'G' }).success).toBe(false)
  })
  it('normalizes excluded apps on parse', () => {
    expect(SettingsSchema.parse({ excludedApps: [' a.exe', 'A.EXE', ''] }).excludedApps).toEqual(['a.exe'])
  })
})

describe('parseSettingsPatch', () => {
  it('contains only the fields that were sent (no defaults filled in)', () => {
    const r = parseSettingsPatch({ paused: true })
    expect(r).toEqual({ ok: true, data: { paused: true } })
  })
  it('does not reset other settings when merged', () => {
    const current = SettingsSchema.parse({ model: 'qwen2.5:3b', paused: true, excludedApps: ['a.exe'] })
    const r = parseSettingsPatch({ defaultAction: 'professional' })
    if (!r.ok) throw new Error(r.message)
    const next = SettingsSchema.parse({ ...current, ...r.data })
    expect(next.model).toBe('qwen2.5:3b')
    expect(next.paused).toBe(true)
    expect(next.excludedApps).toEqual(['a.exe'])
    expect(next.defaultAction).toBe('professional')
  })
  it('rejects invalid values with a message and ignores the hotkey and unknown keys', () => {
    expect(parseSettingsPatch({ ollamaUrl: 'nope' })).toMatchObject({ ok: false })
    expect(parseSettingsPatch({ hotkey: 'Ctrl+Alt+F1', bogus: 1 })).toEqual({ ok: true, data: {} })
    expect(parseSettingsPatch(null)).toMatchObject({ ok: false })
  })
  it('normalizes excluded apps', () => {
    expect(parseSettingsPatch({ excludedApps: [' a.exe', 'A.EXE'] })).toEqual({
      ok: true,
      data: { excludedApps: ['a.exe'] }
    })
  })
})

describe('parseSettingsLenient', () => {
  it('keeps valid fields when another field is invalid', () => {
    const s = parseSettingsLenient({ model: 'qwen2.5:3b', hotkey: 'nonsense', ollamaUrl: 'bad', paused: true })
    expect(s.model).toBe('qwen2.5:3b')
    expect(s.paused).toBe(true)
    expect(s.hotkey).toBe('Alt+Shift+G')
    expect(s.ollamaUrl).toBe('http://127.0.0.1:11434')
  })
  it('ignores removed live-check fields and an old default action', () => {
    const s = parseSettingsLenient({
      model: 'qwen2.5:3b',
      autoCheck: true,
      chipPosition: { x: 10, y: 20 },
      defaultAction: 'rewrite'
    })
    expect(s.model).toBe('qwen2.5:3b')
    expect(s.defaultAction).toBe('correct')
    expect(s).not.toHaveProperty('autoCheck')
    expect(s).not.toHaveProperty('chipPosition')
  })
  it('returns defaults for garbage input', () => {
    expect(parseSettingsLenient(null)).toEqual(SettingsSchema.parse({}))
    expect(parseSettingsLenient('x')).toEqual(SettingsSchema.parse({}))
  })
})
