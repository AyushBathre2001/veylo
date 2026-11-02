import { app, nativeImage } from 'electron'
import { join } from 'node:path'

let cached: Electron.NativeImage | null = null

/** The Veylo icon, for windows, the tray, and notifications. */
export function appIcon(): Electron.NativeImage {
  if (!cached) {
    const file = app.isPackaged
      ? join(process.resourcesPath, 'icon.png')
      : join(__dirname, '../../src/renderer/assets/icon.png')
    cached = nativeImage.createFromPath(file)
  }
  return cached
}
