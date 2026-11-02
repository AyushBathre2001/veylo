import type { AppError } from '@shared/contracts'

export type SanitizeResult = { ok: true; text: string } | { ok: false; error: AppError }

const PREAMBLE =
  /^\s*(?:sure|certainly|of course|okay|ok)?[\s,!.]*(?:here(?:'s| is| are)\b[^\n]{0,80}:|(?:the\s+)?(?:corrected|revised|improved|rewritten|edited)\s+(?:text|version|sentence|message)\b[^\n]{0,40}:)\s*/i

const QUOTE_PAIRS: [string, string][] = [
  ['"', '"'],
  ["'", "'"],
  ['\u201c', '\u201d'],
  ['\u2018', '\u2019']
]

/** Cleans model output down to just the revised text, or reports why it can't be used. */
export function sanitizeOutput(raw: string, input: string): SanitizeResult {
  let text = raw.replace(/<\/?text>/gi, '').trim()

  text = text.replace(PREAMBLE, '')

  // Strip a code fence wrapping the whole answer, unless the user's input used fences.
  if (!input.includes('```')) {
    const fenced = text.match(/^```[\w-]*\n([\s\S]*?)\n?```$/)
    if (fenced) text = fenced[1]
  }

  // Strip wrapping quotes the model added (only when the input wasn't itself quoted).
  const inputTrimmed = input.trim()
  for (const [open, close] of QUOTE_PAIRS) {
    if (
      text.length > 1 &&
      text.startsWith(open) &&
      text.endsWith(close) &&
      !(inputTrimmed.startsWith(open) && inputTrimmed.endsWith(close)) &&
      !text.slice(1, -1).includes(open)
    ) {
      text = text.slice(1, -1)
      break
    }
  }

  text = text.trim()
  text = stripDashes(text).trim()

  if (!text) {
    return {
      ok: false,
      error: { code: 'EMPTY_RESPONSE', message: 'The model returned an empty response. Try again.' }
    }
  }
  if (text.length > input.length * 3 + 100) {
    return {
      ok: false,
      error: {
        code: 'MALFORMED_RESPONSE',
        message: 'The model returned an unexpectedly long response. Try again or use a different model.'
      }
    }
  }
  return { ok: true, text }
}

/**
 * Removes em dashes and en dashes so a model slip still reads like a normal sentence.
 * Hyphens inside words are left alone. A number range such as 3–5 becomes 3-5.
 */
export function stripDashes(text: string): string {
  return text
    .replace(/(\d)\u2013(\d)/g, '$1-$2')
    .replace(/\s*\u2014\s*/g, ', ')
    .replace(/\s+\u2013\s+/g, ', ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
}

