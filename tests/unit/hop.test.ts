import { describe, expect, test } from 'vitest'

import { getHops } from '../../src/lib/hop'

const OPTIONS = { drop: 300, dropMs: 400, hopMs: 200, lift: 40, quickestMs: 100 }
const SPOTS = [
  { x: 0, y: 50 },
  { x: 30, y: 60 },
  { x: 60, y: 40 },
  { x: 90, y: 50 },
]

describe('getHops', () => {
  const hops = getHops(SPOTS, OPTIONS)

  test('lands once on every spot, quicker each time', () => {
    expect(hops.landings).toEqual([400, 600, 750, 850])
    expect(hops.total).toBe(850)
  })

  test('starts above the first spot and ends on the last', () => {
    expect(hops.y[0]?.transform).toBe('translateY(-250.00px)')
    expect(hops.y.at(-1)).toMatchObject({ offset: 1, transform: 'translateY(50.00px)' })
    expect(hops.x.at(-1)).toMatchObject({ offset: 1, transform: 'translateX(90.00px)' })
  })

  test('rises above both ends of a hop', () => {
    expect(hops.y[2]?.transform).toBe('translateY(10.00px)')
  })

  test('has nothing to play without spots', () => {
    expect(getHops([], OPTIONS)).toEqual({ landings: [], total: 0, x: [], y: [] })
  })
})
