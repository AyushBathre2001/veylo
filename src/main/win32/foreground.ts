import type { Rect } from '../windows/placement'
import { api } from './api'

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000

export interface WindowInfo {
  hwnd: number
  pid: number
  /** Executable file name, e.g. "slack.exe". Empty if it could not be read. */
  processName: string
}

export function getProcessName(pid: number): string {
  const handle = api.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
  if (!handle) return ''
  try {
    const buf = new Uint16Array(1024)
    const size = [buf.length]
    if (!api.QueryFullProcessImageNameW(handle, 0, buf, size)) return ''
    const full = String.fromCharCode(...buf.subarray(0, size[0]))
    return full.slice(full.lastIndexOf('\\') + 1)
  } finally {
    api.CloseHandle(handle)
  }
}

export function getForegroundWindow(): WindowInfo | null {
  const hwnd = api.GetForegroundWindow()
  if (!hwnd) return null
  const pid = [0]
  api.GetWindowThreadProcessId(hwnd, pid)
  return { hwnd, pid: pid[0], processName: getProcessName(pid[0]) }
}

export function getWindowBounds(hwnd: number): Rect | null {
  const rect = { left: 0, top: 0, right: 0, bottom: 0 }
  if (!api.GetWindowRect(hwnd, rect)) return null
  const width = rect.right - rect.left
  const height = rect.bottom - rect.top
  if (width <= 0 || height <= 0) return null
  return { x: rect.left, y: rect.top, width, height }
}

export function isWindowAlive(hwnd: number): boolean {
  return api.IsWindow(hwnd)
}

/** Best-effort focus restore. Windows may refuse; callers must verify via getForegroundWindow. */
export function focusWindow(hwnd: number): boolean {
  return api.SetForegroundWindow(hwnd)
}
