import type { QuaternionWxyz } from '../types/protocol'

export interface ThreeQuaternion {
  x: number
  y: number
  z: number
  w: number
}

export type OrientationMapping =
  | 'sensor'
  | 'correct-x-axis'
  | 'correct-y-axis'
  | 'correct-z-axis'

const AXIS_CORRECTIONS: Record<Exclude<OrientationMapping, 'sensor'>, QuaternionWxyz> = {
  'correct-x-axis': {
    w: Math.SQRT1_2,
    x: 0,
    y: 0,
    z: -Math.SQRT1_2,
  },
  'correct-y-axis': {
    w: Math.SQRT1_2,
    x: 0,
    y: 0,
    z: Math.SQRT1_2,
  },
  'correct-z-axis': {
    w: Math.SQRT1_2,
    x: Math.SQRT1_2,
    y: 0,
    z: 0,
  },
}

function multiplyQuaternions(
  left: QuaternionWxyz,
  right: QuaternionWxyz,
): QuaternionWxyz {
  return {
    w: left.w * right.w - left.x * right.x - left.y * right.y - left.z * right.z,
    x: left.w * right.x + left.x * right.w + left.y * right.z - left.z * right.y,
    y: left.w * right.y - left.x * right.z + left.y * right.w + left.z * right.x,
    z: left.w * right.z + left.x * right.y - left.y * right.x + left.z * right.w,
  }
}

function mapOrientationBasis(
  value: QuaternionWxyz,
  correction: QuaternionWxyz,
): QuaternionWxyz {
  const inverseCorrection = {
    w: correction.w,
    x: -correction.x,
    y: -correction.y,
    z: -correction.z,
  }
  return multiplyQuaternions(
    multiplyQuaternions(correction, value),
    inverseCorrection,
  )
}

export function toThreeQuaternion(
  value: QuaternionWxyz,
  mapping: OrientationMapping = 'sensor',
): ThreeQuaternion {
  const magnitude = Math.hypot(value.w, value.x, value.y, value.z)
  if (!Number.isFinite(magnitude) || magnitude < 1e-6) {
    throw new RangeError('Quaternion must have a finite, non-zero magnitude')
  }

  const normalized = {
    w: value.w / magnitude,
    x: value.x / magnitude,
    y: value.y / magnitude,
    z: value.z / magnitude,
  }
  const mapped =
    mapping === 'sensor'
      ? normalized
      : mapOrientationBasis(normalized, AXIS_CORRECTIONS[mapping])
  const mappedMagnitude = Math.hypot(mapped.w, mapped.x, mapped.y, mapped.z)

  return {
    x: mapped.x / mappedMagnitude,
    y: mapped.y / mappedMagnitude,
    z: mapped.z / mappedMagnitude,
    w: mapped.w / mappedMagnitude,
  }
}

export function sequenceDelta(previous: number, current: number): number | null {
  const delta = (current - previous) >>> 0
  if (delta === 0 || delta >= 0x8000_0000) {
    return null
  }
  return delta
}
