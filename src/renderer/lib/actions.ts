import type { Action } from '@shared/defaults'

export const ACTION_LABELS: Record<Action, string> = {
  correct: 'Correct grammar',
  improve: 'Improve',
  rewrite: 'Rewrite'
}

export const ACTION_SHORT: Record<Action, string> = {
  correct: 'Correct',
  improve: 'Improve',
  rewrite: 'Rewrite'
}

export const ACTION_HINTS: Record<Action, string> = {
  correct: 'Grammar and spelling',
  improve: 'Clearer wording',
  rewrite: 'A fresh version'
}

export const ACTION_LIST: Action[] = ['correct', 'improve', 'rewrite']
