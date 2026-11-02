export interface Point {
  x: number
  y: number
}
export interface Size {
  width: number
  height: number
}
export interface Rect extends Point, Size {}

const OFFSET_X = 12
const OFFSET_Y = 18
const MARGIN = 8

/** Places a popup just below-right of the cursor, flipping/clamping so it stays inside workArea. */
export function placePopup(cursor: Point, size: Size, workArea: Rect): Point {
  const right = workArea.x + workArea.width
  const bottom = workArea.y + workArea.height

  let x = cursor.x + OFFSET_X
  if (x + size.width > right - MARGIN) x = right - size.width - MARGIN

  let y = cursor.y + OFFSET_Y
  if (y + size.height > bottom - MARGIN) y = cursor.y - OFFSET_Y - size.height

  x = Math.max(workArea.x + MARGIN, x)
  y = Math.max(workArea.y + MARGIN, Math.min(y, bottom - size.height - MARGIN))
  return { x: Math.round(x), y: Math.round(y) }
}
