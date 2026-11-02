import { app, ipcMain } from 'electron'
import { z } from 'zod'
import { IPC, type AppInfo, type HotkeyResult, type UpdateSettingsResult } from '@shared/ipc'
import { parseSettingsPatch } from '@shared/defaults'
import { isValidAccelerator } from '@shared/accelerator'
import {
  ApplyRequestSchema,
  WriteRequestSchema,
  type ApplyResult,
  type WriteResult
} from '@shared/contracts'
import { getSettings, updateSettings } from './settings'
import { applySuggestion } from './flow/apply'
import { registerHotkey, unregisterHotkey } from './flow/hotkey'
import { getCapture, setCapture } from './flow/state'
import { getStatus, runWrite } from './ollama/client'
import { applyLaunchAtStartup } from './startup'
import { expandPopup, getPopupBounds, hidePopup, movePopup, reshowPopup } from './windows/popup'
import { suspendAutoCheck } from './flow/autocheck'
import { openSettingsWindow } from './windows/settings'

const inFlight = new Map<string, AbortController>()
let applying = false

const TestOllamaSchema = z.object({ ollamaUrl: z.string(), allowRemoteOllama: z.boolean() })

export function registerIpc(hooks: { onSettingsChanged(): void }): void {
  ipcMain.handle(
    IPC.appInfo,
    (): AppInfo => ({ name: app.getName(), version: app.getVersion() })
  )

  ipcMain.handle(IPC.getSettings, () => getSettings())

  ipcMain.handle(IPC.updateSettings, (_e, raw: unknown): UpdateSettingsResult => {
    const parsed = parseSettingsPatch(raw)
    if (!parsed.ok) return { ok: false, settings: getSettings(), message: parsed.message }
    const settings = updateSettings(parsed.data)
    if ('launchAtStartup' in parsed.data) applyLaunchAtStartup(settings.launchAtStartup)
    hooks.onSettingsChanged()
    return { ok: true, settings }
  })

  ipcMain.handle(IPC.getStatus, () => getStatus(getSettings()))

  ipcMain.handle(IPC.testOllama, (_e, raw: unknown) => {
    const parsed = TestOllamaSchema.safeParse(raw)
    if (!parsed.success) {
      return {
        ok: false,
        models: [],
        modelInstalled: false,
        error: { code: 'OLLAMA_UNAVAILABLE', message: 'Invalid request.' }
      }
    }
    return getStatus({ ...parsed.data, model: getSettings().model })
  })

  ipcMain.handle(IPC.setHotkey, (_e, raw: unknown): HotkeyResult => {
    const accelerator = z.string().safeParse(raw)
    if (!accelerator.success || !isValidAccelerator(accelerator.data)) {
      return { ok: false, message: 'Use at least one modifier (Ctrl, Alt, Shift) plus a letter, digit, F-key, or Space.' }
    }
    const previous = getSettings().hotkey
    if (registerHotkey(accelerator.data)) {
      updateSettings({ hotkey: accelerator.data })
      return { ok: true }
    }
    registerHotkey(previous) // keep the working shortcut
    return { ok: false, message: `${accelerator.data} is already in use by another app. Pick a different shortcut.` }
  })

  ipcMain.handle(IPC.hotkeyCapture, (_e, active: unknown) => {
    // Suspend the global hotkey while recording, so pressing it doesn't trigger Veylo.
    if (active === true) unregisterHotkey()
    else registerHotkey(getSettings().hotkey)
  })

  ipcMain.handle(IPC.openSettings, () => openSettingsWindow())

  ipcMain.handle(IPC.write, async (_e, raw: unknown): Promise<WriteResult> => {
    const parsed = WriteRequestSchema.safeParse(raw)
    if (!parsed.success) {
      return { ok: false, error: { code: 'MALFORMED_RESPONSE', message: 'Invalid request.' } }
    }
    const req = parsed.data
    const controller = new AbortController()
    inFlight.set(req.id, controller)
    try {
      return await runWrite({
        action: req.action,
        text: req.text,
        settings: getSettings(),
        signal: controller.signal
      })
    } finally {
      inFlight.delete(req.id)
    }
  })

  ipcMain.handle(IPC.popupHide, () => hidePopup())
  ipcMain.handle(IPC.popupExpand, () => expandPopup())
  ipcMain.handle(IPC.popupBounds, () => getPopupBounds())
  ipcMain.handle(IPC.popupMove, (_e, raw: unknown) => {
    const parsed = z.object({ x: z.number(), y: z.number() }).safeParse(raw)
    if (parsed.success) movePopup(parsed.data.x, parsed.data.y)
  })

  ipcMain.handle(IPC.apply, async (_e, raw: unknown): Promise<ApplyResult> => {
    const parsed = ApplyRequestSchema.safeParse(raw)
    const capture = getCapture()
    if (!parsed.success || !capture) {
      return {
        ok: false,
        copied: false,
        error: { code: 'PASTE_FAILED', message: 'There is no captured selection to apply to.' }
      }
    }
    if (applying) {
      return { ok: false, copied: false, error: { code: 'PASTE_FAILED', message: 'Already applying.' } }
    }
    applying = true
    suspendAutoCheck(true)
    try {
      hidePopup()
      const result = await applySuggestion({
        capture,
        suggestion: parsed.data.text,
        force: parsed.data.force
      })
      if (result.ok) setCapture(null)
      else reshowPopup() // keep the popup (and the user's text) so they can retry or copy
      return result
    } finally {
      applying = false
      suspendAutoCheck(false)
    }
  })

  ipcMain.handle(IPC.cancel, (_e, id: unknown) => {
    const parsed = z.string().safeParse(id)
    if (parsed.success) inFlight.get(parsed.data)?.abort()
  })
}
