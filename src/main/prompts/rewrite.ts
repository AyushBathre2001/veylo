import { COMMON_RULES } from './rules'

export const REWRITE_PROMPT = `${COMMON_RULES}

Task: Rewrite the text.
- Rephrase it more freely so it reads naturally, while keeping exactly the same meaning and intent.
- You may change wording and sentence structure.
- Do not invent details or change what the writer is committing to.`
