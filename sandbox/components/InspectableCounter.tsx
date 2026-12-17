import type { CubicBezier, SpringParameters, XYPoint } from 'onyxia/controls'

export function InspectableCounter({
  count,
}: {
  count: number
  step: number
  offset: XYPoint
  easing: CubicBezier
  spring: SpringParameters
}) {
  return <p data-testid="api-count">Count {count}</p>
}
