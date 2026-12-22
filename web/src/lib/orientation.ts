import type { QuaternionWxyz } from '../types/protocol'

export interface ThreeQuaternion {
  x: number
  y: number
  z: number
  w: number
}

export type OrientationMapping = 'sensor' | 'swap-xy'

const XY_SWAP_CORRECTION: QuaternionWxyz = {
  w: 0,
  x: Math.SQRT1_2,
  y: Math.SQRT1_2,
  z: 0,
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
    mapping === 'swap-xy'
      ? {
          w:
            normalized.w * XY_SWAP_CORRECTION.w -
            normalized.x * XY_SWAP_CORRECTION.x -
            normalized.y * XY_SWAP_CORRECTION.y -
            normalized.z * XY_SWAP_CORRECTION.z,
          x:
            normalized.w * XY_SWAP_CORRECTION.x +
            normalized.x * XY_SWAP_CORRECTION.w +
            normalized.y * XY_SWAP_CORRECTION.z -
            normalized.z * XY_SWAP_CORRECTION.y,
          y:
            normalized.w * XY_SWAP_CORRECTION.y -
            normalized.x * XY_SWAP_CORRECTION.z +
            normalized.y * XY_SWAP_CORRECTION.w +
            normalized.z * XY_SWAP_CORRECTION.x,
          z:
            normalized.w * XY_SWAP_CORRECTION.z +
            normalized.x * XY_SWAP_CORRECTION.y -
            normalized.y * XY_SWAP_CORRECTION.x +
            normalized.z * XY_SWAP_CORRECTION.w,
        }
      : normalized

  return {
    x: mapped.x,
    y: mapped.y,
    z: mapped.z,
    w: mapped.w,
  }
}

export function sequenceDelta(previous: number, current: number): number | null {
  const delta = (current - previous) >>> 0
  if (delta === 0 || delta >= 0x8000_0000) {
    return null
  }
  return delta
}
