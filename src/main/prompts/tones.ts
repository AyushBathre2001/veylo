import { COMMON_RULES } from './rules'

const restyle = (tone: string): string => `${COMMON_RULES}

Task: Restyle the text.
- Keep the same meaning, facts, names, and commitments.
- ${tone}
- Do not add jokes, memes, or details that are not in the input.`

export const PROFESSIONAL_PROMPT = restyle(
  'Write it in a clear, polite, workplace-ready voice. Stay direct. Do not sound stiff or corporate.'
)

export const CASUAL_PROMPT = restyle(
  'Write it the way someone would say it in relaxed everyday speech. Keep it natural and easy to read.'
)

export const MODERN_PROMPT = restyle(
  'Write it in a current, clean voice. Sound up to date without leaning on slang or trend words.'
)

export const GENZ_PROMPT = restyle(
  'Write it with natural current slang that a reader can still follow. Do not force memes or stack slang.'
)
