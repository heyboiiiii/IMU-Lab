import type { QuaternionWxyz } from '../types/protocol'

export interface ThreeQuaternion {
  x: number
  y: number
  z: number
  w: number
}

export type OrientationMapping = 'sensor' | 'correct-y-axis'

const XY_AXIS_CORRECTION: QuaternionWxyz = {
  w: Math.SQRT1_2,
  x: 0,
  y: 0,
  z: Math.SQRT1_2,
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

function mapOrientationBasis(value: QuaternionWxyz): QuaternionWxyz {
  const inverseCorrection = {
    ...XY_AXIS_CORRECTION,
    z: -XY_AXIS_CORRECTION.z,
  }
  return multiplyQuaternions(
    multiplyQuaternions(XY_AXIS_CORRECTION, value),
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
  const mapped = mapping === 'correct-y-axis' ? mapOrientationBasis(normalized) : normalized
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
