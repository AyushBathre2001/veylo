import { describe, expect, it } from 'vitest'
import { placeCardNear, placeChipBottomLeft, placePopup } from './placement'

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

describe('placeChipBottomLeft', () => {
  const chip = { width: 52, height: 52 }
  const host = { x: 200, y: 80, width: 900, height: 700 }

  it('sits at the bottom-left outside the host', () => {
    const p = placeChipBottomLeft(host, chip, work)
    expect(p.x + chip.width).toBeLessThanOrEqual(host.x)
    expect(p.y + chip.height).toBeLessThanOrEqual(host.y + host.height)
    expect(p.y).toBeGreaterThanOrEqual(host.y + host.height - chip.height - 10)
  })

  it('uses the right edge when the left side would leave the screen', () => {
    const p = placeChipBottomLeft({ x: 0, y: 80, width: 40, height: 400 }, chip, work)
    expect(p.x).toBeGreaterThanOrEqual(40)
  })
})

describe('placeCardNear', () => {
  it('shifts the card left when the widget is near the right edge', () => {
    const p = placeCardNear({ x: 1800, y: 100, width: 52, height: 52 }, { width: 480, height: 500 }, work)
    expect(p.x + 480).toBeLessThanOrEqual(1920 - 8)
    expect(p.y).toBe(100)
  })
})
