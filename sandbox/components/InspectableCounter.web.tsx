import type { CubicBezier, SpringParameters, XYPoint } from 'onyxia/controls'
import { useDevtoolsElement } from '@onyxia-js/devtools/bridge/web'

export function InspectableCounter({
  count,
  step,
  offset,
  easing,
  spring,
}: {
  count: number
  step: number
  offset: XYPoint
  easing: CubicBezier
  spring: SpringParameters
}) {
  const ref = useDevtoolsElement({
    name: 'Counter',
    props: { count, step, offset, easing, spring },
    tweakIds: [
      'demo.counter.step',
      'demo.counter.accent',
      'demo.counter.emphasis',
      'demo.counter.offset',
      'demo.counter.easing',
      'demo.counter.spring',
    ],
  })

  return (
    <p ref={ref} data-testid="api-count">
      Count {count}
    </p>
  )
}
