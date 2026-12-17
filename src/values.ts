import type { CubicBezier, SpringParameters, XYAxis, XYPoint } from 'onyxia/controls'

export function isCubicBezier(value: unknown): value is CubicBezier {
  if (!Array.isArray(value) || value.length !== 4) {
    return false
  }

  const [x1, y1, x2, y2] = value

  return (
    Number.isFinite(x1) &&
    Number.isFinite(y1) &&
    Number.isFinite(x2) &&
    Number.isFinite(y2) &&
    x1 >= 0 &&
    x1 <= 1 &&
    x2 >= 0 &&
    x2 <= 1
  )
}

const springBounds = {
  stiffness: { min: 1, max: 1000 },
  damping: { min: 0, max: 100 },
} as const

export function isSpringParameters(value: unknown): value is SpringParameters {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2) {
    return false
  }

  const { stiffness, damping } = value as Partial<SpringParameters>

  return (
    Object.hasOwn(value, 'stiffness') &&
    Object.hasOwn(value, 'damping') &&
    typeof stiffness === 'number' &&
    stiffness >= springBounds.stiffness.min &&
    stiffness <= springBounds.stiffness.max &&
    typeof damping === 'number' &&
    damping >= springBounds.damping.min &&
    damping <= springBounds.damping.max
  )
}

export function isXYAxis(value: unknown): value is XYAxis {
  if (!value || typeof value !== 'object') {
    return false
  }

  const { min, max, step } = value as Partial<XYAxis>

  return (
    typeof min === 'number' &&
    typeof max === 'number' &&
    Number.isFinite(max - min) &&
    max > min &&
    (step === undefined || (typeof step === 'number' && Number.isFinite(step) && step > 0))
  )
}

export function isXYPoint(value: unknown): value is XYPoint {
  if (!value || typeof value !== 'object') {
    return false
  }

  const { x, y } = value as Partial<XYPoint>

  return (
    Object.keys(value).length === 2 &&
    Object.hasOwn(value, 'x') &&
    Object.hasOwn(value, 'y') &&
    Number.isFinite(x) &&
    Number.isFinite(y)
  )
}
