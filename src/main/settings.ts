import { app } from 'electron'
import { join } from 'node:path'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { SettingsSchema, parseSettingsLenient, type Settings } from '@shared/defaults'

let cache: Settings | null = null

const file = (): string => join(app.getPath('userData'), 'settings.json')

export function getSettings(): Settings {
  if (cache) return cache
  try {
    cache = parseSettingsLenient(JSON.parse(readFileSync(file(), 'utf8')))
  } catch {
    cache = SettingsSchema.parse({})
  }
  return cache
}

/** Validates and persists a partial update. Settings never contain user writing. */
export function updateSettings(patch: Partial<Settings>): Settings {
  // Merge onto the current values; every field is present, so nothing is reset to a default.
  const next = SettingsSchema.parse({ ...getSettings(), ...patch })
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(next, null, 2), 'utf8')
  cache = next
  return next
}
