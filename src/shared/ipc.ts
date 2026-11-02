import type { ApplyRequest, ApplyResult, OllamaStatus, WriteRequest, WriteResult } from './contracts'
import type { Action, Settings } from './defaults'

export const IPC = {
  appInfo: 'app:info',
  getSettings: 'settings:get',
  updateSettings: 'settings:update',
  getStatus: 'ollama:status',
  write: 'write:run',
  cancel: 'write:cancel',
  popupSession: 'popup:session',
  popupHide: 'popup:hide',
  popupExpand: 'popup:expand',
  popupMove: 'popup:move',
  popupBounds: 'popup:bounds',
  apply: 'popup:apply',
  testOllama: 'ollama:test',
  setHotkey: 'settings:setHotkey',
  hotkeyCapture: 'settings:hotkeyCapture',
  openSettings: 'window:openSettings'
} as const

export interface HotkeyResult {
  ok: boolean
  /** Why the shortcut was not changed. */
  message?: string
}

export interface UpdateSettingsResult {
  ok: boolean
  settings: Settings
  /** Set when a value was rejected; nothing was changed. */
  message?: string
}

export interface AppInfo {
  name: string
  version: string
}

/** Sent to the popup each time the hotkey captures (or fails to capture) text. */
export interface PopupSession {
  /** Selected text from the target app. Empty means the user should type or paste. */
  text: string
  action: Action
  /** Process name of the app the text came from, e.g. "slack.exe". Empty if unknown. */
  targetName: string
  /** True when a selection was captured, so Apply can paste back into that app. */
  canApply: boolean
  /** True when Apply should replace the whole focused field, not a selection. */
  replaceField?: boolean
  /** Chip shows only the logo until the user opens the card. Hotkey sessions use the card. */
  presentation?: 'chip' | 'card'
  /** Already computed, so the popup must not request it again. */
  suggestion?: { text: string; model: string; durationMs: number }
}

/** API exposed to renderers through the preload script. */
export interface LocalWriteApi {
  getAppInfo(): Promise<AppInfo>
  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Omit<Settings, 'hotkey'>>): Promise<UpdateSettingsResult>
  getStatus(): Promise<OllamaStatus>
  /** Checks an Ollama URL without saving it. */
  testOllama(ollamaUrl: string, allowRemoteOllama: boolean): Promise<OllamaStatus>
  /** Changes the global hotkey; the old one stays active if the new one can't be registered. */
  setHotkey(accelerator: string): Promise<HotkeyResult>
  /** Suspends the global hotkey while the user is recording a new one. */
  hotkeyCapture(active: boolean): Promise<void>
  openSettings(): Promise<void>
  write(req: WriteRequest): Promise<WriteResult>
  cancel(id: string): Promise<void>
  /** Subscribes to popup sessions. Returns an unsubscribe function. */
  onPopupSession(cb: (session: PopupSession) => void): () => void
  hidePopup(): Promise<void>
  /** Grows the logo chip into the suggestion card. */
  expandPopup(): Promise<void>
  movePopup(x: number, y: number): Promise<void>
  getPopupBounds(): Promise<{ x: number; y: number; width: number; height: number } | null>
  /** Replaces the captured selection in the original app with `text`. */
  apply(req: ApplyRequest): Promise<ApplyResult>
}
