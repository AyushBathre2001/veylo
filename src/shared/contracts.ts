import { z } from 'zod'
import { ACTIONS, type Settings } from './defaults'
import { ERROR_CODES, type ErrorCode } from './errors'

export const WriteRequestSchema = z.object({
  id: z.string().min(1).max(100),
  action: z.enum(ACTIONS),
  text: z.string()
})
export type WriteRequest = z.infer<typeof WriteRequestSchema>

export interface AppError {
  code: ErrorCode
  message: string
}

export type WriteResult =
  | { ok: true; text: string; model: string; durationMs: number }
  | { ok: false; error: AppError }

export const ApplyRequestSchema = z.object({
  text: z.string().min(1).max(50_000),
  /** Skip the "selection unchanged" check (user chose "Apply anyway"). */
  force: z.boolean()
})
export type ApplyRequest = z.infer<typeof ApplyRequestSchema>

export type ApplyResult =
  | { ok: true }
  | {
      ok: false
      error: AppError
      /** True if the suggestion was left on the clipboard so the user can paste it manually. */
      copied: boolean
    }

export interface OllamaStatus {
  ok: boolean
  /** Names of installed models when reachable. */
  models: string[]
  /** True when the configured model is installed. */
  modelInstalled: boolean
  error?: AppError
}

export { ERROR_CODES }
export type { Settings }
