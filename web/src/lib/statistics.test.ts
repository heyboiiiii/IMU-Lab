import { describe, expect, it } from 'vitest'
import { calculateStatistics } from './statistics'

describe('descriptive statistics', () => {
  it('calculates population mean, standard deviation, and range', () => {
    expect(calculateStatistics([1, 2, 3])).toEqual({
      mean: 2,
      standardDeviation: Math.sqrt(2 / 3),
      minimum: 1,
      maximum: 3,
    })
  })

  it('does not produce statistics for empty or non-finite samples', () => {
    expect(calculateStatistics([])).toBeNull()
    expect(calculateStatistics([0, Number.NaN])).toBeNull()
  })
})
