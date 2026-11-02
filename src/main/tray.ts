import { Menu, Tray, app } from 'electron'
import { APP_NAME } from '@shared/brand'
import { appIcon } from './icon'

export interface TrayHandlers {
  openWriter(): void
  openSettings(): void
  isPaused(): boolean
  setPaused(paused: boolean): void
}

export interface TrayController {
  /** Rebuilds the menu and tooltip, e.g. after the paused setting changed. */
  refresh(): void
}

export function createTray(handlers: TrayHandlers): TrayController {
  const tray = new Tray(appIcon())

  const refresh = (): void => {
    const paused = handlers.isPaused()
    tray.setToolTip(paused ? `${APP_NAME} (paused)` : APP_NAME)
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open writer', click: handlers.openWriter },
        { label: 'Settings…', click: handlers.openSettings },
        { type: 'separator' },
        {
          label: `Pause ${APP_NAME}`,
          type: 'checkbox',
          checked: paused,
          click: (item) => handlers.setPaused(item.checked)
        },
        { type: 'separator' },
        { label: `Quit ${APP_NAME}`, click: () => app.quit() }
      ])
    )
  }

  refresh()
  tray.on('click', handlers.openWriter)
  return { refresh }
}
