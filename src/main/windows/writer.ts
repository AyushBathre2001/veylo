import { BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { APP_NAME } from '@shared/brand'
import { appIcon } from '../icon'

let writer: BrowserWindow | null = null

export function openWriterWindow(): void {
  if (writer && !writer.isDestroyed()) {
    if (writer.isMinimized()) writer.restore()
    writer.show()
    writer.focus()
    return
  }

  writer = new BrowserWindow({
    width: 640,
    height: 720,
    minWidth: 420,
    minHeight: 480,
    title: APP_NAME,
    icon: appIcon(),
    backgroundColor: '#f1f5f9',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  writer.once('ready-to-show', () => writer?.show())
  writer.on('closed', () => {
    writer = null
  })

  // Block navigation and new windows; external links open in the default browser.
  writer.webContents.on('will-navigate', (e) => e.preventDefault())
  writer.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void writer.loadURL(`${devUrl}/writer/index.html`)
  else void writer.loadFile(join(__dirname, '../renderer/writer/index.html'))
}
