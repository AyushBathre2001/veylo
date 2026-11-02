import { app } from 'electron'

/**
 * Registers or removes Veylo from Windows startup. Only done for the installed app: in
 * development the executable is Electron itself, which must not be added to startup.
 * The app is started hidden (--hidden) so it lives in the tray without opening a window.
 */
export function applyLaunchAtStartup(enabled: boolean): void {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] })
}
