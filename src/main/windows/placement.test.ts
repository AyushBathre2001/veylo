import { describe, expect, it } from 'vitest'
import { placePopup } from './placement'

const work = { x: 0, y: 0, width: 1920, height: 1040 }
const size = { width: 460, height: 380 }

describe('placePopup', () => {
  it('places below-right of the cursor when there is room', () => {
    expect(placePopup({ x: 100, y: 100 }, size, work)).toEqual({ x: 112, y: 118 })
  })
  it('shifts left near the right edge', () => {
    const p = placePopup({ x: 1900, y: 100 }, size, work)
    expect(p.x + size.width).toBeLessThanOrEqual(1920 - 8)
  })
  it('flips above the cursor near the bottom edge', () => {
    const p = placePopup({ x: 100, y: 1000 }, size, work)
    expect(p.y + size.height).toBeLessThanOrEqual(1000)
  })
  it('stays inside a secondary monitor with a negative origin', () => {
    const second = { x: -1920, y: 0, width: 1920, height: 1040 }
    const p = placePopup({ x: -10, y: 1030 }, size, second)
    expect(p.x).toBeGreaterThanOrEqual(-1920)
    expect(p.x + size.width).toBeLessThanOrEqual(0)
    expect(p.y).toBeGreaterThanOrEqual(0)
    expect(p.y + size.height).toBeLessThanOrEqual(1040)
  })
  it('clamps when the work area is smaller than the popup', () => {
    const tiny = { x: 0, y: 0, width: 300, height: 200 }
    expect(placePopup({ x: 150, y: 100 }, size, tiny)).toEqual({ x: 8, y: 8 })
  })
})
