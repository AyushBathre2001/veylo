import { api } from './api'

const CF_UNICODETEXT = 13
const GMEM_MOVEABLE = 0x0002
/** Safety cap so copying something huge (e.g. a big image) never stalls the hotkey. */
const MAX_SNAPSHOT_BYTES = 32 * 1024 * 1024

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export interface ClipboardSnapshot {
  formats: { format: number; data: Buffer }[]
  /** False if some content could not be copied; restoring would then lose data, so skip it. */
  complete: boolean
}

/** Formats that are GDI handles or display-only, which cannot be copied as raw bytes. */
function isHandleFormat(f: number): boolean {
  return (
    f === 2 || // CF_BITMAP
    f === 3 || // CF_METAFILEPICT
    f === 9 || // CF_PALETTE
    f === 14 || // CF_ENHMETAFILE
    (f >= 0x80 && f <= 0x8f) ||
    (f >= 0x200 && f <= 0x3ff)
  )
}

async function openClipboard(): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    if (api.OpenClipboard(0)) return true
    await sleep(10)
  }
  return false
}

async function withClipboard<T>(fn: () => T): Promise<T | null> {
  if (!(await openClipboard())) return null
  try {
    return fn()
  } finally {
    api.CloseClipboard()
  }
}

export const getSequenceNumber = (): number => api.GetClipboardSequenceNumber()

function readHandle(handle: unknown): Buffer | null {
  if (!handle) return null
  const size = Number(api.GlobalSize(handle))
  if (!size) return Buffer.alloc(0)
  const ptr = api.GlobalLock(handle)
  if (!ptr) return null
  try {
    const out = Buffer.alloc(size)
    api.CopyFromPtr(out, ptr, size)
    return out
  } finally {
    api.GlobalUnlock(handle)
  }
}

/** Reads the clipboard's Unicode text, or null if there is none. */
export async function readText(): Promise<string | null> {
  return withClipboard(() => {
    const data = readHandle(api.GetClipboardData(CF_UNICODETEXT))
    if (!data) return null
    let end = data.length - (data.length % 2)
    for (let i = 0; i + 1 < end; i += 2) {
      if (data[i] === 0 && data[i + 1] === 0) {
        end = i
        break
      }
    }
    return data.subarray(0, end).toString('utf16le')
  })
}

export async function snapshot(): Promise<ClipboardSnapshot> {
  const result = await withClipboard<ClipboardSnapshot>(() => {
    const snap: ClipboardSnapshot = { formats: [], complete: true }
    let total = 0
    for (let f = api.EnumClipboardFormats(0); f !== 0; f = api.EnumClipboardFormats(f)) {
      if (isHandleFormat(f)) {
        snap.complete = false
        continue
      }
      const data = readHandle(api.GetClipboardData(f))
      total += data?.length ?? 0
      if (!data || total > MAX_SNAPSHOT_BYTES) {
        snap.complete = false
        continue
      }
      snap.formats.push({ format: f, data })
    }
    return snap
  })
  return result ?? { formats: [], complete: false }
}

let privacyFormats: { exclude: number; history: number; cloud: number } | null = null

/** Marks content so Windows clipboard history (Win+V) and cloud sync ignore it. */
function addPrivacyFormats(): void {
  privacyFormats ??= {
    exclude: api.RegisterClipboardFormatW('ExcludeClipboardContentFromMonitorProcessing'),
    history: api.RegisterClipboardFormatW('CanIncludeInClipboardHistory'),
    cloud: api.RegisterClipboardFormatW('CanUploadToCloudClipboard')
  }
  const zero = Buffer.alloc(4)
  setData(privacyFormats.exclude, zero)
  setData(privacyFormats.history, zero)
  setData(privacyFormats.cloud, zero)
}

function setData(format: number, data: Buffer): boolean {
  const mem = api.GlobalAlloc(GMEM_MOVEABLE, data.length)
  if (!mem) return false
  const ptr = api.GlobalLock(mem)
  if (!ptr) {
    api.GlobalFree(mem)
    return false
  }
  api.CopyToPtr(ptr, data, data.length)
  api.GlobalUnlock(mem)
  if (!api.SetClipboardData(format, mem)) {
    api.GlobalFree(mem)
    return false
  }
  return true
}

/** Replaces the clipboard with text, hidden from clipboard history and cloud sync. */
export async function writeText(text: string): Promise<boolean> {
  const ok = await withClipboard(() => {
    api.EmptyClipboard()
    const data = Buffer.from(text + '\0', 'utf16le')
    const written = setData(CF_UNICODETEXT, data)
    addPrivacyFormats()
    return written
  })
  return ok === true
}

/** Puts a previously captured snapshot back, also hidden from clipboard history. */
export async function restore(snap: ClipboardSnapshot): Promise<boolean> {
  const ok = await withClipboard(() => {
    api.EmptyClipboard()
    for (const { format, data } of snap.formats) setData(format, data)
    if (snap.formats.length > 0) addPrivacyFormats()
    return true
  })
  return ok === true
}
