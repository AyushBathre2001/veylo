import type { Action } from '@shared/defaults'

export const ACTION_LABELS: Record<Action, string> = {
  correct: 'Correct grammar',
  professional: 'Professional',
  casual: 'Casual',
  modern: 'Modern',
  genz: 'Gen Z'
}

export const ACTION_SHORT: Record<Action, string> = {
  correct: 'Correct',
  professional: 'Professional',
  casual: 'Casual',
  modern: 'Modern',
  genz: 'Gen Z'
}

export const ACTION_HINTS: Record<Action, string> = {
  correct: 'Grammar and spelling',
  professional: 'Clear and polite',
  casual: 'Relaxed everyday speech',
  modern: 'Current and clean',
  genz: 'Natural current slang'
}

export const ACTION_LIST: Action[] = ['correct', 'professional', 'casual', 'modern', 'genz']
