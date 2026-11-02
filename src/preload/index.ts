import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type LocalWriteApi, type PopupSession } from '../shared/ipc'

const api: LocalWriteApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.appInfo),
  getSettings: () => ipcRenderer.invoke(IPC.getSettings),
  updateSettings: (patch) => ipcRenderer.invoke(IPC.updateSettings, patch),
  getStatus: () => ipcRenderer.invoke(IPC.getStatus),
  testOllama: (ollamaUrl, allowRemoteOllama) =>
    ipcRenderer.invoke(IPC.testOllama, { ollamaUrl, allowRemoteOllama }),
  setHotkey: (accelerator) => ipcRenderer.invoke(IPC.setHotkey, accelerator),
  hotkeyCapture: (active) => ipcRenderer.invoke(IPC.hotkeyCapture, active),
  openSettings: () => ipcRenderer.invoke(IPC.openSettings),
  write: (req) => ipcRenderer.invoke(IPC.write, req),
  cancel: (id) => ipcRenderer.invoke(IPC.cancel, id),
  onPopupSession: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, session: PopupSession): void => cb(session)
    ipcRenderer.on(IPC.popupSession, listener)
    return () => ipcRenderer.removeListener(IPC.popupSession, listener)
  },
  hidePopup: () => ipcRenderer.invoke(IPC.popupHide),
  expandPopup: () => ipcRenderer.invoke(IPC.popupExpand),
  movePopup: (x, y) => ipcRenderer.invoke(IPC.popupMove, { x, y }),
  getPopupBounds: () => ipcRenderer.invoke(IPC.popupBounds),
  apply: (req) => ipcRenderer.invoke(IPC.apply, req)
}

contextBridge.exposeInMainWorld('localwrite', api)
