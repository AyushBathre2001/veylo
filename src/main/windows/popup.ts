import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'node:path'
import { APP_NAME } from '@shared/brand'
import { IPC, type PopupSession } from '@shared/ipc'
import { appIcon } from '../icon'
import { placePopup, type Rect } from './placement'

const CARD = { width: 480, height: 500 }
/** Ignore blur events right after showing; Windows can briefly shuffle focus. */
const BLUR_GRACE_MS = 400

let popup: BrowserWindow | null = null
let loaded = false
let shownAt = 0

/** Creates the popup hidden and preloads it, so the hotkey feels instant. */
export function createPopupWindow(): void {
  popup = new BrowserWindow({
    ...CARD,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    title: APP_NAME,
    icon: appIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  popup.setAlwaysOnTop(true, 'screen-saver')

  popup.webContents.on('did-finish-load', () => {
    loaded = true
  })
  popup.webContents.on('will-navigate', (e) => e.preventDefault())
  popup.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  popup.on('blur', () => {
    if (Date.now() - shownAt > BLUR_GRACE_MS) hidePopup()
  })
  popup.on('closed', () => {
    popup = null
    loaded = false
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void popup.loadURL(`${devUrl}/popup/index.html`)
  else void popup.loadFile(join(__dirname, '../renderer/popup/index.html'))
}

export function showPopup(session: PopupSession): void {
  if (!popup || popup.isDestroyed()) createPopupWindow()
  const win = popup!

  const cursor = screen.getCursorScreenPoint()
  const { workArea } = screen.getDisplayNearestPoint(cursor)
  const pos = placePopup(cursor, CARD, workArea)
  win.setBounds({ ...pos, ...CARD })

  const deliver = (): void => {
    win.webContents.send(IPC.popupSession, session)
    shownAt = Date.now()
    win.show()
    win.focus()
  }
  if (loaded) deliver()
  else win.webContents.once('did-finish-load', deliver)
}

export function movePopup(nextX: number, nextY: number): void {
  if (!popup || popup.isDestroyed()) return
  const bounds = popup.getBounds()
  const { workArea } = screen.getDisplayNearestPoint({ x: nextX, y: nextY })
  const maxX = workArea.x + workArea.width - bounds.width - 8
  const maxY = workArea.y + workArea.height - bounds.height - 8
  popup.setBounds({
    x: Math.round(Math.max(workArea.x + 8, Math.min(nextX, maxX))),
    y: Math.round(Math.max(workArea.y + 8, Math.min(nextY, maxY))),
    width: bounds.width,
    height: bounds.height
  })
}

/** Brings the popup back with its current state (e.g. after Apply failed). */
export function getPopupBounds(): Rect | null {
  if (!popup || popup.isDestroyed()) return null
  return popup.getBounds()
}

/** Brings the popup back with its current state (e.g. after Apply failed). */
export function reshowPopup(): void {
  if (!popup || popup.isDestroyed()) return
  shownAt = Date.now()
  popup.show()
  popup.focus()
}

export function hidePopup(): void {
  if (popup && !popup.isDestroyed() && popup.isVisible()) popup.hide()
}

export function isPopupFocused(): boolean {
  return !!popup && !popup.isDestroyed() && popup.isFocused()
}
