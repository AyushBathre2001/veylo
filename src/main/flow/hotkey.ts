import { globalShortcut } from 'electron'
import { captureSelection } from './capture'
import { setCapture } from './state'
import { getSettings } from '../settings'
import { notify } from '../notify'
import { showPopup } from '../windows/popup'
import { suspendAutoCheck } from './autocheck'
import { APP_NAME } from '@shared/brand'

let busy = false

async function onHotkey(): Promise<void> {
  if (busy) return
  busy = true
  suspendAutoCheck(true)
  try {
    const settings = getSettings()
    if (settings.paused) {
      notify(`${APP_NAME} is paused`, 'Resume it from the tray menu or settings.')
      return
    }

    const outcome = await captureSelection({
      excludedApps: settings.excludedApps,
      ownPid: process.pid
    })

    switch (outcome.kind) {
      case 'excluded':
        notify(`${APP_NAME} is off for this app`, `${outcome.target.processName} is in your excluded apps.`)
        return
      case 'text':
        setCapture({
          hwnd: outcome.target.hwnd,
          processName: outcome.target.processName,
          text: outcome.text
        })
        showPopup({
          text: outcome.text,
          action: settings.defaultAction,
          targetName: outcome.target.processName,
          canApply: true
        })
        return
      case 'empty':
        setCapture(null)
        showPopup({
          text: '',
          action: settings.defaultAction,
          targetName: outcome.target?.processName ?? '',
          canApply: false
        })
        return
      case 'self':
        setCapture(null)
        showPopup({ text: '', action: settings.defaultAction, targetName: '', canApply: false })
        return
    }
  } finally {
    busy = false
    suspendAutoCheck(false)
  }
}

export function unregisterHotkey(): void {
  globalShortcut.unregisterAll()
}

/** (Re)registers the global hotkey. Returns false if the accelerator is invalid or taken. */
export function registerHotkey(accelerator: string): boolean {
  globalShortcut.unregisterAll()
  try {
    return globalShortcut.register(accelerator, () => void onHotkey())
  } catch {
    return false
  }
}
