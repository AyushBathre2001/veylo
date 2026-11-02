import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'node:path'
import { APP_NAME } from '@shared/brand'
import { IPC, type PopupSession } from '@shared/ipc'
import { appIcon } from '../icon'
import { placeCardNear, placeChipBottomLeft, clampChipPosition, placePopup, type Point, type Rect } from './placement'
import { getSettings, updateSettings } from '../settings'

const CARD = { width: 480, height: 500 }
export const CHIP = { width: 52, height: 52 }
/** Ignore blur events right after showing; Windows can briefly shuffle focus. */
const BLUR_GRACE_MS = 400

let popup: BrowserWindow | null = null
let loaded = false
let shownAt = 0
/** Hotkey sessions close when they lose focus. Auto-check sessions stay up while the user types. */
let dismissOnBlur = true
let autoVisible = false
let saveChipTimer: ReturnType<typeof setTimeout> | null = null

function scheduleChipSave(x: number, y: number): void {
  if (saveChipTimer) clearTimeout(saveChipTimer)
  saveChipTimer = setTimeout(() => {
    updateSettings({ chipPosition: { x, y } })
    saveChipTimer = null
  }, 350)
}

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
    if (!dismissOnBlur) return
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

export function showPopup(
  session: PopupSession,
  opts?: { activate?: boolean; host?: Rect }
): void {
  if (!popup || popup.isDestroyed()) createPopupWindow()
  const win = popup!
  dismissOnBlur = opts?.activate !== false
  autoVisible = !dismissOnBlur
  const chip = session.presentation === 'chip'
  const size = chip ? CHIP : CARD

  const cursor = screen.getCursorScreenPoint()
  const { workArea } = screen.getDisplayNearestPoint(opts?.host ?? cursor)
  let pos: Point
  if (chip) {
    const saved = getSettings().chipPosition
    if (saved) pos = clampChipPosition(saved, size, workArea)
    else if (opts?.host) pos = placeChipBottomLeft(opts.host, size, workArea)
    else pos = placePopup(cursor, size, workArea)
  } else {
    pos = placePopup(cursor, size, workArea)
  }
  win.setBounds({ ...pos, ...size })

  const deliver = (): void => {
    win.webContents.send(IPC.popupSession, session)
    shownAt = Date.now()
    if (dismissOnBlur) {
      win.show()
      win.focus()
    } else {
      win.showInactive()
    }
  }
  if (loaded) deliver()
  else win.webContents.once('did-finish-load', deliver)
}

/** Grows the logo chip into the full suggestion card, keeping it on screen. */
export function expandPopup(): void {
  if (!popup || popup.isDestroyed()) return
  const current = popup.getBounds()
  const { workArea } = screen.getDisplayNearestPoint({ x: current.x, y: current.y })
  const pos = placeCardNear(current, CARD, workArea)
  popup.setBounds({ ...pos, ...CARD })
  autoVisible = true
  shownAt = Date.now()
  popup.show()
  popup.focus()
}

export function movePopup(nextX: number, nextY: number): void {
  if (!popup || popup.isDestroyed()) return
  const bounds = popup.getBounds()
  const { workArea } = screen.getDisplayNearestPoint({ x: nextX, y: nextY })
  const maxX = workArea.x + workArea.width - bounds.width - 8
  const maxY = workArea.y + workArea.height - bounds.height - 8
  const x = Math.round(Math.max(workArea.x + 8, Math.min(nextX, maxX)))
  const y = Math.round(Math.max(workArea.y + 8, Math.min(nextY, maxY)))
  popup.setBounds({
    x,
    y,
    width: bounds.width,
    height: bounds.height
  })
  if (bounds.width === CHIP.width && bounds.height === CHIP.height) scheduleChipSave(x, y)
}

export function getPopupBounds(): Rect | null {
  if (!popup || popup.isDestroyed()) return null
  return popup.getBounds()
}

/** Brings the popup back with its current state (e.g. after Apply failed). */
export function reshowPopup(): void {
  if (!popup || popup.isDestroyed()) return
  shownAt = Date.now()
  if (!dismissOnBlur) autoVisible = true
  popup.show()
  popup.focus()
}

export function hidePopup(): void {
  autoVisible = false
  if (popup && !popup.isDestroyed() && popup.isVisible()) popup.hide()
}

export function isAutoPopupVisible(): boolean {
  return autoVisible && !!popup && !popup.isDestroyed() && popup.isVisible()
}

export function isPopupFocused(): boolean {
  return !!popup && !popup.isDestroyed() && popup.isFocused()
}
