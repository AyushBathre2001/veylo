import { describe, expect, it } from 'vitest'
import { decideAutoCheck, normalizeField } from './field'

describe('normalizeField', () => {
  it('trims and unifies newlines', () => {
    expect(normalizeField('  a\r\nb\r c  ')).toBe('a\nb\n c')
  })
})

describe('decideAutoCheck', () => {
  it('waits until the text is long enough and stable', () => {
    expect(decideAutoCheck(null, 'short', 0).decision).toBe('wait')
    const first = decideAutoCheck(null, 'i has went to the store', 1000)
    expect(first.decision).toBe('wait')
    expect(first.track?.text).toBe('i has went to the store')
    const early = decideAutoCheck(first.track, 'i has went to the store', 1400)
    expect(early.decision).toBe('wait')
    const ready = decideAutoCheck(first.track, 'i has went to the store', 1700)
    expect(ready.decision).toBe('check')
    expect(ready.track?.checked).toBe('i has went to the store')
  })

  it('does not check the same text twice', () => {
    const ready = decideAutoCheck(
      { text: 'i has went to the store', since: 0, checked: null },
      'i has went to the store',
      800
    )
    expect(decideAutoCheck(ready.track, 'i has went to the store', 2000).decision).toBe('wait')
  })

  it('resets when the field changes so the open card can close', () => {
    const track = { text: 'i has went to the store', since: 0, checked: 'i has went to the store' }
    const next = decideAutoCheck(track, 'i has went to the store yesterday', 900)
    expect(next.decision).toBe('reset')
    expect(next.track?.checked).toBeNull()
  })

  it('resets when the field becomes too short', () => {
    const track = { text: 'i has went to the store', since: 0, checked: null }
    expect(decideAutoCheck(track, 'hi', 900)).toEqual({ track: null, decision: 'reset' })
  })
})
