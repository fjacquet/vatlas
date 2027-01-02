import { describe, expect, it } from 'vitest'
import { toRatio } from './columnMap'

describe('toRatio', () => {
  // RVTools "%" columns are percentages: 1 means 1 %, not 100 %.
  it.each([
    [0, 0],
    [0.5, 0.005],
    [1, 0.01],
    [2, 0.02],
    [100, 1],
  ])('reads %s %% as %s', (percent, ratio) => {
    expect(toRatio(percent)).toBeCloseTo(ratio)
  })
})
