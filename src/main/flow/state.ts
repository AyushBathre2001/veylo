/** What the hotkey captured, kept so Apply can paste back into the same window. */
export interface Capture {
  hwnd: number
  processName: string
  text: string
  /** Apply selects the whole field, then pastes. */
  replaceField?: boolean
}

let current: Capture | null = null

export const getCapture = (): Capture | null => current
export const setCapture = (c: Capture | null): void => {
  current = c
}
