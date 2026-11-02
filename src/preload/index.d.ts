import type { LocalWriteApi } from '../shared/ipc'

declare global {
  interface Window {
    localwrite: LocalWriteApi
  }
}

export {}
