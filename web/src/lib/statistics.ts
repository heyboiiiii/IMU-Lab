export interface AxisStatistics {
  mean: number
  standardDeviation: number
  minimum: number
  maximum: number
}

export function calculateStatistics(values: number[]): AxisStatistics | null {
  if (values.length === 0 || values.some((value) => !Number.isFinite(value))) {
    return null
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
  return {
    mean,
    standardDeviation: Math.sqrt(variance),
    minimum: Math.min(...values),
    maximum: Math.max(...values),
  }
}
