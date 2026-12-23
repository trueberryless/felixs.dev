import { describe, expect, test } from 'vitest'

import { getDiscSize, getDotKind, getStretchTransform, getStretchVector } from '../../src/lib/dot-shape'

const link = {
  height: 200,
  isButtonPill: false,
  isExternal: false,
  isGraphic: false,
  isInline: false,
  isLink: true,
  isTextField: false,
  width: 300,
}

describe('getDotKind', () => {
  test('shows where a big link leads', () => {
    expect(getDotKind(link)).toEqual({ icon: 'open', kind: 'disc' })
    expect(getDotKind({ ...link, isExternal: true })).toEqual({ icon: 'external', kind: 'disc' })
  })

  test('underlines links in text and wraps small controls', () => {
    expect(getDotKind({ ...link, height: 20, isInline: true }).kind).toBe('line')
    expect(getDotKind({ ...link, height: 20 }).kind).toBe('wrap')
    expect(getDotKind({ ...link, height: 20, isLink: false }).kind).toBe('wrap')
  })

  test('pours into buttons and becomes a caret in fields', () => {
    expect(getDotKind({ ...link, isButtonPill: true }).kind).toBe('inside')
    expect(getDotKind({ ...link, isTextField: true }).kind).toBe('caret')
  })

  test('rings chart parts and big controls that are not links', () => {
    expect(getDotKind({ ...link, isGraphic: true }).kind).toBe('ring')
    expect(getDotKind({ ...link, isLink: false }).kind).toBe('ring')
  })
})

test('getDiscSize keeps the disc small on small targets', () => {
  expect(getDiscSize({ height: 72, width: 72 })).toBeLessThan(getDiscSize({ height: 210, width: 140 }))
})

describe('getStretchVector', () => {
  test('is the same in opposite directions', () => {
    const right = getStretchVector(3000, 0)
    const left = getStretchVector(-3000, 0)

    expect(left.x).toBeCloseTo(right.x)
    expect(left.y).toBeCloseTo(right.y)
  })

  test('grows with speed up to a limit', () => {
    const slow = getStretchVector(500, 0).x
    const fast = getStretchVector(5000, 0).x

    expect(fast).toBeGreaterThan(slow)
    expect(getStretchVector(1e6, 0).x).toBeLessThanOrEqual(0.62)
    expect(getStretchVector(0, 0)).toEqual({ x: 0, y: 0 })
  })
})

test('getStretchTransform keeps the area', () => {
  const { long, short } = getStretchTransform(0.3, 0.2)

  expect(long * short).toBeCloseTo(1)
})
