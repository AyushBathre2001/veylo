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

const GAP = 10

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.max(min, Math.min(value, max))
}

/**
 * Default spot for the logo chip: bottom-left of the host window (outside on the left).
 * Falls back to the right edge when the left side would leave the screen.
 */
export function placeChipBottomLeft(host: Rect, size: Size, workArea: Rect): Point {
  const rightEdge = workArea.x + workArea.width
  const bottomEdge = workArea.y + workArea.height

  let x = host.x - GAP - size.width
  const y = clamp(host.y + host.height - size.height - GAP, workArea.y + MARGIN, bottomEdge - size.height - MARGIN)

  if (x < workArea.x + MARGIN) x = host.x + host.width + GAP

  x = clamp(x, workArea.x + MARGIN, rightEdge - size.width - MARGIN)
  return { x: Math.round(x), y: Math.round(y) }
}

export function clampChipPosition(point: Point, size: Size, workArea: Rect): Point {
  const rightEdge = workArea.x + workArea.width
  const bottomEdge = workArea.y + workArea.height
  return {
    x: Math.round(clamp(point.x, workArea.x + MARGIN, rightEdge - size.width - MARGIN)),
    y: Math.round(clamp(point.y, workArea.y + MARGIN, bottomEdge - size.height - MARGIN))
  }
}

/** Grows a card from a small widget while keeping the card inside the work area. */
export function placeCardNear(anchor: Rect, card: Size, workArea: Rect): Point {
  const rightEdge = workArea.x + workArea.width
  const bottomEdge = workArea.y + workArea.height
  let x = anchor.x
  let y = anchor.y
  if (x + card.width > rightEdge - MARGIN) x = anchor.x + anchor.width - card.width
  x = clamp(x, workArea.x + MARGIN, rightEdge - card.width - MARGIN)
  y = clamp(y, workArea.y + MARGIN, bottomEdge - card.height - MARGIN)
  return { x: Math.round(x), y: Math.round(y) }
}
