import { MAX_INPUT_CHARS } from '@shared/limits'

/** Ignore snippets shorter than this so a few characters do not call the model. */
export const MIN_AUTO_CHARS = 12
/** Wait until the field has stopped changing before checking it. */
export const AUTO_STABLE_MS = 700

export function normalizeField(value: string): string {
  return value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
}

export interface AutoTrack {
  text: string
  since: number
  /** Field text already sent to the model. */
  checked: string | null
}

export type AutoDecision = 'wait' | 'reset' | 'check'

/**
 * Decides whether a focused field should be checked. `reset` means the field changed
 * (or became too short) and any open suggestion should close.
 */
export function decideAutoCheck(
  track: AutoTrack | null,
  raw: string | null,
  now: number,
  stableMs = AUTO_STABLE_MS,
  minChars = MIN_AUTO_CHARS
): { track: AutoTrack | null; decision: AutoDecision } {
  const text = raw === null ? '' : normalizeField(raw)
  if (text.length < minChars || text.length > MAX_INPUT_CHARS) {
    return { track: null, decision: track ? 'reset' : 'wait' }
  }
  if (!track || track.text !== text) {
    return { track: { text, since: now, checked: null }, decision: track ? 'reset' : 'wait' }
  }
  if (now - track.since < stableMs) return { track, decision: 'wait' }
  if (track.checked === text) return { track, decision: 'wait' }
  return { track: { ...track, checked: text }, decision: 'check' }
}
