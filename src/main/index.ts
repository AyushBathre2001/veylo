import { app, globalShortcut, session } from 'electron'
import { registerIpc } from './ipc'
import { registerHotkey } from './flow/hotkey'
import { getSettings, updateSettings } from './settings'
import { notify } from './notify'
import { ensureLocalOllamaRunning } from './ollama/launch'
import { applyLaunchAtStartup } from './startup'
import { createTray } from './tray'
import { createPopupWindow } from './windows/popup'
import { openSettingsWindow } from './windows/settings'
import { openWriterWindow } from './windows/writer'
import { APP_ID, APP_NAME } from '@shared/brand'

const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => openWriterWindow())

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID)

    // Strict CSP in production; the dev server needs inline scripts and websockets for HMR.
    if (!process.env['ELECTRON_RENDERER_URL']) {
      session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        callback({
          responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [CSP] }
        })
      })
    }

    const tray = createTray({
      openWriter: openWriterWindow,
      openSettings: openSettingsWindow,
      isPaused: () => getSettings().paused,
      setPaused: (paused) => {
        updateSettings({ paused })
        tray.refresh()
      }
    })
    registerIpc({ onSettingsChanged: () => tray.refresh() })
    createPopupWindow()

    const settings = getSettings()
    const { hotkey, launchAtStartup } = settings
    applyLaunchAtStartup(launchAtStartup)
    void ensureLocalOllamaRunning(settings)
    if (!registerHotkey(hotkey)) {
      notify(
        `${APP_NAME} hotkey unavailable`,
        `${hotkey} could not be registered. Another app may be using it. Pick a new one in Settings.`
      )
      openSettingsWindow()
    }

    // Show the writer on launch so the app is visibly alive, unless started with --hidden
    // (used for launch at login, and by automated tests).
    if (!process.argv.includes('--hidden')) openWriterWindow()
  })

  app.on('will-quit', () => globalShortcut.unregisterAll())

  // Tray app: keep running when all windows are closed.
  app.on('window-all-closed', () => {})
}
