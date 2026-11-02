import { describe, expect, it } from 'vitest'
import { sanitizeOutput } from './sanitize'

const ok = (raw: string, input = 'i has a apple'): string => {
  const r = sanitizeOutput(raw, input)
  if (!r.ok) throw new Error(r.error.code)
  return r.text
}

describe('sanitizeOutput', () => {
  it('passes clean text through', () => {
    expect(ok('I have an apple.')).toBe('I have an apple.')
  })
  it('strips preambles', () => {
    expect(ok('Here is the corrected text:\nI have an apple.')).toBe('I have an apple.')
    expect(ok("Sure! Here's the revised version:\n\nI have an apple.")).toBe('I have an apple.')
    expect(ok('Corrected text: I have an apple.')).toBe('I have an apple.')
  })
  it('strips wrapping quotes', () => {
    expect(ok('"I have an apple."')).toBe('I have an apple.')
    expect(ok('\u201cI have an apple.\u201d')).toBe('I have an apple.')
  })
  it('keeps quotes when the input was quoted', () => {
    expect(ok('"Hello there"', '"hello there"')).toBe('"Hello there"')
  })
  it('keeps interior quotes', () => {
    expect(ok('He said "hi" and "bye"', 'he said "hi" and "bye"')).toBe('He said "hi" and "bye"')
  })
  it('strips code fences and leaked tags', () => {
    expect(ok('```\nI have an apple.\n```')).toBe('I have an apple.')
    expect(ok('<text>I have an apple.</text>')).toBe('I have an apple.')
  })
  it('keeps fences when the input used them', () => {
    expect(ok('```js\nlet a = 1\n```', '```js\nlet a=1\n```')).toBe('```js\nlet a = 1\n```')
  })
  it('does not strip a legitimate sentence starting with "Here"', () => {
    expect(ok('Here is my plan for tomorrow.', 'here is my plan for tomorow')).toBe(
      'Here is my plan for tomorrow.'
    )
  })
  it('rejects empty output', () => {
    const r = sanitizeOutput('  \n', 'x')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.code).toBe('EMPTY_RESPONSE')
  })
  it('rejects output much longer than the input', () => {
    const r = sanitizeOutput('word '.repeat(200), 'hi')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.code).toBe('MALFORMED_RESPONSE')
  })
  it('replaces em dashes and en dashes, and keeps word hyphens', () => {
    expect(ok('Bring the notes \u2014 the short ones.')).toBe('Bring the notes, the short ones.')
    expect(ok('Use 3\u20135 examples, then stop.')).toBe('Use 3-5 examples, then stop.')
    expect(ok('Monday \u2013 Friday works.')).toBe('Monday, Friday works.')
    expect(ok('A well-known plan.')).toBe('A well-known plan.')
  })
})
