import { z } from 'zod'
import { isValidAccelerator } from './accelerator'

export const ACTIONS = ['correct', 'improve', 'rewrite'] as const
export type Action = (typeof ACTIONS)[number]

export const DEFAULT_EXCLUDED_APPS = [
  'WindowsTerminal.exe',
  'cmd.exe',
  'powershell.exe',
  'pwsh.exe',
  'conhost.exe'
]

export const DEFAULT_HOTKEY = 'Alt+Shift+G'

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** Trims, drops blanks, and removes case-insensitive duplicates. */
export function normalizeExcludedApps(list: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of list) {
    const name = raw.trim()
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase())
      out.push(name)
    }
  }
  return out
}

export const SettingsSchema = z.object({
  ollamaUrl: z.string().refine(isHttpUrl, 'Must be an http or https URL').default('http://127.0.0.1:11434'),
  allowRemoteOllama: z.boolean().default(false),
  model: z.string().default('llama3.2:3b-instruct-q4_K_M'),
  hotkey: z.string().refine(isValidAccelerator, 'Invalid shortcut').default(DEFAULT_HOTKEY),
  defaultAction: z.enum(ACTIONS).default('correct'),
  launchAtStartup: z.boolean().default(false),
  paused: z.boolean().default(false),
  /** Read the focused text box while typing and offer a correction. */
  autoCheck: z.boolean().default(true),
  /** Last on-screen position of the live-check logo chip. */
  chipPosition: z.object({ x: z.number(), y: z.number() }).optional(),
  excludedApps: z.array(z.string()).transform(normalizeExcludedApps).default(DEFAULT_EXCLUDED_APPS)
})

export type Settings = z.infer<typeof SettingsSchema>

export type SettingsPatch = Partial<Omit<Settings, 'hotkey'>>

/**
 * Validates a partial settings update, checking only the fields that were sent.
 * (Zod's `.partial()` would fill in defaults for missing fields and silently reset them.)
 * The hotkey is excluded on purpose: changing it must go through the hotkey channel.
 */
export function parseSettingsPatch(
  raw: unknown
): { ok: true; data: SettingsPatch } | { ok: false; message: string } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, message: 'Invalid settings.' }
  const input = raw as Record<string, unknown>
  const data: Record<string, unknown> = {}
  for (const [key, schema] of Object.entries(SettingsSchema.shape)) {
    if (key === 'hotkey' || !(key in input) || input[key] === undefined) continue
    const field = (schema as z.ZodType).safeParse(input[key])
    if (!field.success) return { ok: false, message: field.error.issues[0]?.message ?? `Invalid ${key}.` }
    data[key] = field.data
  }
  return { ok: true, data: data as SettingsPatch }
}

/**
 * Parses a settings file, keeping every valid field and falling back to the default for any
 * invalid one, so a single bad value never resets the user's other settings.
 */
export function parseSettingsLenient(raw: unknown): Settings {
  const strict = SettingsSchema.safeParse(raw)
  if (strict.success) return strict.data
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const kept: Record<string, unknown> = {}
  for (const [key, schema] of Object.entries(SettingsSchema.shape)) {
    const field = (schema as z.ZodType).safeParse(obj[key])
    if (field.success && obj[key] !== undefined) kept[key] = field.data
  }
  return SettingsSchema.parse(kept)
}
